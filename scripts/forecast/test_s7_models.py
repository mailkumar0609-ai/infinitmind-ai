"""Tests for s7_models.py. Run: python3 scripts/forecast/test_s7_models.py"""
import os, sys
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
import s7_models as s7

UNI = ['c1', 'c2', 'c3']
CO_CH = {'c1': 'A', 'c2': 'A', 'c3': 'B'}


def paper(n, **co):
    ch = Counter()
    for c, v in co.items():
        ch[CO_CH[c]] += v
    return {'n': n, 'co': Counter(co), 'ch': ch}


def toy():
    data = {y: paper(10, c1=5, c2=3, c3=2) for y in range(2005, 2020)}
    data[2020] = paper(10, c3=10)  # a shock in the last year
    ctx = dict(data=data, universe=UNI, co_ch=CO_CH, hier_params=(0.5, 1, 8))
    ctx['feat'] = lambda y: s7.features(data, y, UNI, CO_CH, Counter(CO_CH.values()))
    return ctx


def test_features_ignore_target_and_future_years():
    ctx = toy()
    f2020 = ctx['feat'](2020)
    ctx['data'][2020] = paper(10, c1=10)  # changing 2020 must not change features for 2020
    assert np.allclose(f2020, ctx['feat'](2020))


def test_every_model_returns_distribution():
    ctx = toy()
    for name, fn in s7.MODELS.items():
        p = fn(ctx, 2021)
        assert set(p) == set(UNI) and abs(sum(p.values()) - 1) < 1e-9, name


def test_years_since_asked_feature():
    ctx = toy()
    i = s7.FEATURE_NAMES.index('years_since_asked')
    f = ctx['feat'](2021)
    assert f[UNI.index('c3'), i] == 1 and f[UNI.index('c1'), i] == 2


def test_calibrator_uses_only_earlier_years():
    data = {y: paper(10, c1=10) for y in range(2012, 2018)}
    preds = {'m': {y: {'c1': 0.5, 'c2': 0.3, 'c3': 0.2} for y in range(2012, 2019)}}
    a = s7.calibrated(preds, data, 'm', 2016, 10, UNI)
    data[2016] = paper(10, c2=5, c3=5)  # the target year's own outcome must not move its calibration
    data[2017] = paper(10, c2=5, c3=5)
    b = s7.calibrated(preds, data, 'm', 2016, 10, UNI)
    assert a == b and a['c1'] > a['c2']


def test_winner_prefers_simpler_on_ties():
    val = {(m, 'co_brier_cal'): 0.25 for m in ['recency', 'hier', 'hazard', 'ensemble', 'lgbm']}
    val[('lgbm', 'co_brier_cal')] = 0.249  # better by less than the 0.002 margin
    assert s7.choose(val) == 'recency'
    val[('hazard', 'co_brier_cal')] = 0.24
    assert s7.choose(val) == 'hazard'


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ok')
