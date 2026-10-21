"""Tests for backtest_frequency.py. Run: python3 scripts/data/test_backtest_frequency.py"""
import os, sys
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
import backtest_frequency as bt

U = ['a', 'b', 'c', 'd']


def year(n, **counts):
    return {'n': n, 'ch': Counter(counts), 'co': Counter(counts)}


def test_no_leakage():
    data = {2019: year(10, a=10), 2020: year(10, b=10), 2021: year(10, c=10)}
    for m in ['last_year', 'freq_all', 'recency', 'freq_07_20']:
        p = bt.predict(m, data, 2021, 'ch', U)
        assert p['c'] == 0, m  # 2021 itself must never be seen when forecasting 2021
    assert bt.predict('last_year', data, 2021, 'ch', U)['b'] == 1


def test_removed_topics_dropped_and_renormalised():
    data = {2020: year(10, a=5, x=5)}  # x is not in the universe (removed chapter)
    p = bt.predict('freq_all', data, 2021, 'ch', U)
    assert set(p) == set(U) and abs(sum(p.values()) - 1) < 1e-9 and p['a'] == 1


def test_recency_weights_recent_more():
    data = {2010: year(10, a=10), 2020: year(10, b=10)}
    p = bt.predict('recency', data, 2021, 'ch', U, half_life=2)
    assert p['b'] > p['a']


def test_metrics():
    pred = {'a': 0.5, 'b': 0.3, 'c': 0.2, 'd': 0.0}
    actual = Counter(a=6, c=4)
    assert bt.recall_at_k(pred, actual, 10, 1) == 0.6
    assert bt.recall_at_k(pred, actual, 10, 2) == 0.6
    assert bt.oracle_at_k(actual, U, 10, 2) == 1.0
    uni = {k: 0.25 for k in U}
    assert abs(bt.recall_at_k(uni, actual, 10, 2) - 0.5) < 1e-9
    assert bt.brier({'a': 0.0}, Counter(), 10) == 0          # predicted never, never came
    assert abs(bt.brier({'a': 1.0}, Counter(a=1), 10) - math_exp_sq()) < 1e-9


def math_exp_sq():
    import math
    return math.exp(-10) ** 2


def test_removed_concepts_not_forecast():
    from ncert_bio_concepts import REMOVED_CONCEPTS
    cur_ch, cur_co, co_ch, _ = bt.syllabus()
    assert len(cur_co) == 126 - len(REMOVED_CONCEPTS) and not REMOVED_CONCEPTS & set(cur_co)
    assert all(co_ch[c] in cur_ch for c in REMOVED_CONCEPTS)  # their chapters are still current


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ok')
