"""Tests for paragraph_plan.py. Run: python scripts/forecast/test_paragraph_plan.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from paragraph_plan import backtest, plan  # noqa: E402


def mk(i, chunk, words=10):
    return {"id": f"l{i}", "chunk_id": chunk, "section_id": "s", "chapter_id": "ch", "text": "w " * words, "words": words}


LINES = [mk(0, "a"), mk(1, "a"), mk(2, "b"), mk(3, "c", 80)]


def test_plan_lists_asked_paragraphs_only_and_ignores_the_target_year():
    links = [{"year": 2020, "line": "l2", "chunk": "b"}, {"year": 2024, "line": "l0", "chunk": "a"},
             {"year": 2027, "line": "l3", "chunk": "c"}]
    rows = plan(LINES, links, 2027)
    # per word: b (10 words, 2020) beats a (20 words, 2024); c was only asked in the target year
    assert [r["chunk_id"] for r in rows] == ["b", "a"], rows
    assert rows[0]["read_pct"] == 9.09 and rows[1]["read_pct"] == 27.27  # whole paragraphs, share of 110 words
    assert rows[1]["asked"] == 1 and rows[1]["last_asked"] == 2024
    print("ok test_plan_lists_asked_paragraphs_only_and_ignores_the_target_year")


def test_backtest_counts_new_lines_of_asked_paragraphs():
    links = [{"year": 2020, "line": "l0", "chunk": "a"}, {"year": 2021, "line": "l1", "chunk": "a"},
             {"year": 2021, "line": "l3", "chunk": "c"}]
    r = backtest(LINES, links, links, [2021])[0]
    assert r["in_list"] == 0.5  # l1 is a new line of an asked paragraph (counted); c was never asked before
    print("ok test_backtest_counts_new_lines_of_asked_paragraphs")


if __name__ == "__main__":
    test_plan_lists_asked_paragraphs_only_and_ignores_the_target_year()
    test_backtest_counts_new_lines_of_asked_paragraphs()
