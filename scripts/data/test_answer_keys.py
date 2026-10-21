"""Tests for cross_check_keys.py, key_status.py and official_keys.py. Run: python scripts/data/test_answer_keys.py"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from cross_check_keys import classify, map_label  # noqa: E402
from key_status import reasoned_decision, render  # noqa: E402
from official_keys import compare, parse_answer, read_key, render_sql  # noqa: E402

OURS = {"A": "Mitochondria", "B": "Golgi body", "C": "Ribosome", "D": "Lysosome"}


def test_map_label_follows_option_text():
    book = {"A": "Ribosome", "B": "Lysosome", "C": "Golgi body", "D": "Mitochondria"}
    assert map_label(book, "A", OURS) == "C"
    assert map_label(book, "D", OURS) == "A"
    assert map_label({"A": "Something else entirely"}, "A", OURS) is None
    print("ok test_map_label_follows_option_text")


def test_classify():
    assert classify("A", "A") == "agree"
    assert classify("A", "B") == "disagree"
    assert classify("A", None) == "unaligned"
    assert classify("-", "A") == "no-key"
    assert classify("BONUS", "A") == "bonus"
    print("ok test_classify")


def test_reasoned_decisions():
    assert reasoned_decision("Resolved: TATA box ...; key corrected to C")
    assert reasoned_decision("Resolved: a-iii, b-iv, c-i, d-ii per NCERT (B)")
    assert not reasoned_decision("Resolved: figure attached from the source page; answer as printed in the source")
    assert not reasoned_decision("Resolved: option A gives the standard hierarchy (NTA key A)")
    assert not reasoned_decision("Resolved: NCERT – iron is absorbed as ferric ions; NTA final key C")
    assert not reasoned_decision("Excluded from tests: figure missing")
    assert not reasoned_decision("Resolved: NTA accepted options 2 and 3; stored as C (ELISA)")
    sql = render({"x_q1": "it's disputed"}, [{"id": "x_q2", "answer": "B,C", "reason": "NTA"}])
    assert "key_status = 'disputed'" in sql and "it''s disputed" in sql and "answer = 'B,C'" in sql
    assert "key_status <> 'official'" in sql
    print("ok test_reasoned_decisions")


def test_parse_answer():
    assert parse_answer("3") == "C"
    assert parse_answer("2,3") == "B,C"
    assert parse_answer("3 & 2") == "B,C"
    assert parse_answer(" b ") == "B"
    assert parse_answer("Dropped") == "BONUS"
    for bad in ("5", "", "E", "1,9"):
        try:
            parse_answer(bad)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad!r}")
    print("ok test_parse_answer")


def test_read_compare_render():
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "P.txt"
        p.write_text("Q.No Answer\n91 1\n92. 3\n93 - 2,4\n", encoding="utf-8")
        key = read_key(p)
        assert key == {91: "A", 92: "C", 93: "B,D"}
        rows = compare("P", {"P_q91": "A", "P_q92": "B", "P_q93": "B", "P_q94": "D"}, key)
        assert [r["status"] for r in rows] == ["match", "changed", "changed", "missing_in_key"]
        sql = render_sql(rows, "NTA final key")
        assert sql.count("update questions") == 3 and "P_q94" not in sql
        assert "Changed from B to match the official key" in sql
        dup = Path(d) / "dup.txt"
        dup.write_text("1 A\n1 B\n", encoding="utf-8")
        try:
            read_key(dup)
        except ValueError:
            pass
        else:
            raise AssertionError("duplicate question accepted")
    print("ok test_read_compare_render")


if __name__ == "__main__":
    test_map_label_follows_option_text()
    test_classify()
    test_reasoned_decisions()
    test_parse_answer()
    test_read_compare_render()
