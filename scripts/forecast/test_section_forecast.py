"""Tests for section_forecast.py. Run: python3 scripts/forecast/test_section_forecast.py"""
import os, sys
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
import section_forecast as sf

SECS = {'a': {'words': 100, 'chapter_id': 'c'}, 'b': {'words': 300, 'chapter_id': 'c'}, 'c': {'words': 600, 'chapter_id': 'c'}}


def rows(**counts):
    out = []
    for s, n in counts.items():
        out += [{'section_id': None if s == 'none' else s}] * n
    return out


def test_predict_uses_only_earlier_years():
    by_year = {2020: rows(a=10), 2021: rows(b=10)}
    p = sf.predict(by_year, 2021)
    assert p == {'a': 1.0}


def test_study_order_is_by_density():
    pred = {'a': 0.2, 'b': 0.3, 'c': 0.5}  # per 100 words: a 0.2, b 0.1, c 0.083
    assert sf.study_order(pred, SECS) == ['a', 'b', 'c']


def test_coverage_interpolates_inside_a_section():
    actual = Counter(a=2, b=6, c=2)
    cov = sf.coverage(['a', 'b', 'c'], SECS, actual, 10, budgets=(0.1, 0.25, 0.4, 1.0))
    assert abs(cov[0.1] - 0.2) < 1e-9          # all of section a
    assert abs(cov[0.25] - 0.5) < 1e-9         # a + half of b
    assert abs(cov[0.4] - 0.8) < 1e-9 and abs(cov[1.0] - 1.0) < 1e-9


def test_unmapped_questions_count_against_coverage():
    actual = Counter(a=5)  # the other 5 questions are from removed topics (no section)
    cov = sf.coverage(['a', 'b', 'c'], SECS, actual, 10, budgets=(1.0,))
    assert cov[1.0] == 0.5


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ok')
