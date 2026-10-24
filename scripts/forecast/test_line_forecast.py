"""Tests for line_forecast.py. Run: python scripts/forecast/test_line_forecast.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from line_forecast import reading_order  # noqa: E402


def mk(i, chunk, section, words):
    return {"id": f"l{i}", "chunk_id": chunk, "section_id": section, "text": "w " * words, "words": words, "order": i}


LINES = [mk(0, "c1", "s1", 10), mk(1, "c1", "s1", 10), mk(2, "c2", "s2", 10), mk(3, "c3", "s2", 70)]


def test_order_and_read_pct():
    links = [{"year": 2020, "line": "l2", "chunk": "c2", "section": "s2"},
             {"year": 2025, "line": "l2", "chunk": "c2", "section": "s2"},
             {"year": 2027, "line": "l0", "chunk": "c1", "section": "s1"}]  # the target year itself: ignored
    rows = reading_order(LINES, links, 2027, (1, 0.25, 2))
    assert [r["line_id"] for r in rows][:2] == ["l2", "l3"], rows  # same section as the asked line beats unasked s1
    assert rows[0]["asked"] == 2 and rows[0]["last_asked"] == 2025
    assert rows[0]["read_pct"] == 10.0 and rows[-1]["read_pct"] == 100.0
    assert [r["line_id"] for r in rows][2:] == ["l0", "l1"]  # ties keep book order; future link not counted
    assert all(r["asked"] == 0 for r in rows[1:])
    print("ok test_order_and_read_pct")


def test_book_weight_breaks_ties():
    """With no past questions, the book density (4th mix weight) decides the order; weight 0 ignores it."""
    book = {"l0": 0.0, "l1": 0.0, "l2": 0.0, "l3": 0.05}
    rows = reading_order(LINES, [], 2027, (1, 0.25, 2, 1), book)
    assert rows[0]["line_id"] == "l3", rows
    rows = reading_order(LINES, [], 2027, (1, 0.25, 2, 0), book)
    assert [r["line_id"] for r in rows] == ["l0", "l1", "l2", "l3"], rows
    print("ok test_book_weight_breaks_ties")


def test_book_density():
    from book_signal import book_density
    lines = [{"id": "a", "chunk_id": "p1", "text": "Photosynthesis uses light energy to fix carbon dioxide"},
             {"id": "b", "chunk_id": "p1", "text": "Chlorophyll absorbs red and blue light"},
             {"id": "c", "chunk_id": "p2", "text": "The heart pumps blood through arteries and veins"}]
    units = [{"text": "How does photosynthesis fix carbon dioxide using light energy?"},
             {"text": "Name the pigment that absorbs red and blue light."},
             {"text": "Completely unrelated words about volcanoes"}]
    d = book_density(lines, units)
    assert d["a"] == d["b"] == 2 / 14 and d["c"] == 0, d  # two matched problems in a 14-word paragraph
    assert book_density(lines, []) == {"a": 0.0, "b": 0.0, "c": 0.0}
    print("ok test_book_density")


def test_setter_model_learns_repeats():
    """The setter model ranks a line asked in many past years above never-asked lines, and only uses earlier years."""
    from setter_model import SetterModel
    lines = [{"id": f"x{i}", "chunk_id": f"c{i // 4}", "section_id": f"s{i // 8}", "chapter_id": "ch1", "text": "word " * 10,
              "words": 10, "order": i, "seq": i % 4} for i in range(40)]
    links = [{"year": y, "line": "x5", "chunk": "c1", "section": "s0"} for y in range(2000, 2020)]
    links += [{"year": y, "line": f"x{(y * 7) % 40}", "chunk": "", "section": ""} for y in range(2000, 2020)]
    links += [{"year": 2020, "line": "x30", "chunk": "c7", "section": "s3"}] * 5  # the target year itself: must be ignored
    sc = SetterModel(lines, links).scores(2020)
    assert max(sc, key=sc.get) == "x5", sorted(sc.items(), key=lambda kv: -kv[1])[:3]
    print("ok test_setter_model_learns_repeats")


if __name__ == "__main__":
    test_setter_model_learns_repeats()
    test_order_and_read_pct()
    test_book_weight_breaks_ties()
    test_book_density()
