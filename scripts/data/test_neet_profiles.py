"""Tests for neet_profiles.py. Run: python scripts/data/test_neet_profiles.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from neet_profiles import build  # noqa: E402


def test_build():
    qs = [
        {"id": "a", "year": 2010, "style": "direct"},
        {"id": "b", "year": 2024, "style": "numerical"},
        {"id": "c", "year": 2025, "style": "statement-based", "review_reason": "symbol or OCR noise"},
        {"id": "d", "year": 2025, "style": "numerical"},
        {"id": "e", "year": 2024, "style": "direct"},  # untagged -> ignored
    ]
    tags = [{"id": k, "chapter_id": "phy11-ch01"} for k in "abcd"] + [{"id": "x", "chapter_id": "phy11-ch02", "duplicate_of": "a"}]
    p = build(qs, tags)
    assert list(p) == ["phy11-ch01"]
    c = p["phy11-ch01"]
    assert c["questions"] == 4 and c["recent"] == 3 and c["years"] == [2010, 2024, 2025]
    # weights: direct 1, numerical 3+3, statement 3 -> total 10
    assert c["styles"] == {"numerical": 0.6, "statement-based": 0.3, "direct": 0.1}
    assert c["numerical_share"] == 0.5
    assert c["examples"] == ["d", "b"]  # newest first, damaged text left out
    print("ok test_neet_profiles")


if __name__ == "__main__":
    test_build()
