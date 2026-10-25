"""Tests for nta_key_pdf.parse. Run: python scripts/data/test_nta_key_pdf.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nta_key_pdf import booklet_code, default_questions, parse  # noqa: E402


def table(n, special=None):
    special = special or {}
    rows = ["NATIONAL TESTING AGENCY", "Test Booklet Code : Q1", "Q.No. Answer Q.No. Answer Q.No. Answer"]
    cells = [f"{q} {special.get(q, (q % 4) + 1)}" for q in range(1, n + 1)]
    rows += ["   ".join(cells[i:i + 3]) for i in range(0, n, 3)]
    return "\n".join(rows)


def test_parse_full_key():
    key = parse(table(200, {7: "Dropped", 12: "2, 4", 13: "1 or 3"}), 200)
    assert len(key) == 200 and key[1] == "2" and key[7] == "DROPPED" and key[12] == "2,4" and key[13] == "1,3"
    assert booklet_code(table(3)) == "Q1"
    print("ok test_parse_full_key")


def test_refuses_incomplete_key():
    try:
        parse(table(150), 200)
    except ValueError as e:
        assert "missing" in str(e)
    else:
        raise AssertionError("an incomplete key must be refused")
    assert default_questions("2025_NEET_main_45") == 180 and default_questions("2023_NEET_main_E1") == 200
    assert default_questions("2019_NEET_main_P1") == 180
    print("ok test_refuses_incomplete_key")


if __name__ == "__main__":
    test_parse_full_key()
    test_refuses_incomplete_key()
