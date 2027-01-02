"""Tests for the quality flags in scripts/extract/physics_chemistry.py.  usage: python3 scripts/extract/test_physics_chemistry.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from physics_chemistry import BLOCKS, OUT, flags_of, importable, style_of, subject_of  # noqa: E402

OK = {"A": "0.1 m/s²", "B": "0.15 m/s²", "C": "0.18 m/s²", "D": "0.2 m/s²"}


def test_clean_question_has_no_flags():
    assert flags_of("A boy standing at the top of a tower of 20 m height drops a stone. The velocity with which it hits the ground is", OK, False) == []
    print("ok test_clean_question_has_no_flags")


def test_damaged_text_is_flagged():
    f = lambda stem, opts=OK: flags_of(stem, opts, False)  # noqa: E731
    assert "minus sign read as ')' (symbol font)" in f("Velocity if a = 1, b = 0, c = ) 1 then")
    assert "chemical formula lost its subscripts" in f("If 5.00 g Na SO is dissolved in 45.0 g of water")
    assert "number broken (√ or fraction lost?)" in f("The force is", {"A": "6 5N", "B": "30N", "C": "24 N", "D": "4 35N"})
    assert "starts mid-sentence (start of the question lost)" in f("point of its trajectory will be")
    assert "needs a figure" in f("The current in the circuit shown in the figure is")
    assert "looks like a Biology question (wrong number matched?)" in f("Which hormone is produced under stress in the liver and kidney?")
    assert "read by OCR from a scan" in flags_of("A clean question about a lens of focal length 20 cm", OK, True)
    print("ok test_damaged_text_is_flagged")


def test_blocks_and_style():
    assert subject_of(2012, 1) == "chemistry" and subject_of(2012, 200) == "physics"
    assert subject_of(2020, 100) == "chemistry" and subject_of(2020, 150) == "physics"
    assert subject_of(2016, 120) is None  # Biology
    assert all(len(b) == 2 and {b[0][2], b[1][2]} == {"physics", "chemistry"} for b in BLOCKS.values())
    assert style_of("Given below are two statements: ...", OK, False) == "statement-based"
    assert style_of("The speed is", {"A": "10 m/s", "B": "20 m/s", "C": "5 m/s", "D": "40 m/s"}, False) == "numerical"
    print("ok test_blocks_and_style")


def test_files_are_drafts_and_importable():
    """The committed files: Physics/Chemistry only, every question a draft with four option texts (nothing invented)."""
    for subj in ("physics", "chemistry"):
        p = OUT / f"{subj}_2007_2025.jsonl"
        if not p.exists():
            continue
        rows = [json.loads(x) for x in p.open(encoding="utf-8") if x.strip()]
        assert rows and all(r["subject"] == subj and r["status"] == "draft" and importable(r) for r in rows)
        assert len({r["id"] for r in rows}) == len(rows)
        assert all(r["needs_review"] == bool(r["review_reason"]) for r in rows)
    print("ok test_files_are_drafts_and_importable")


def test_examgoal_files():
    """AIPMT 1988–2006 + NEET 2026 files: drafts only, own paper ids (_EG), never live, answers A–D or none."""
    for name in ("physics_chemistry_examgoal.jsonl", "biology_2026_main.jsonl"):
        p = OUT / name
        if not p.exists():
            continue
        rows = [json.loads(x) for x in p.open(encoding="utf-8") if x.strip()]
        assert rows and len({r["id"] for r in rows}) == len(rows)
        assert all(r["status"] == "draft" and r["needs_review"] and "_EG_q" in r["id"] for r in rows)
        assert all((r["answer"] in (None, "BONUS") or set(r["answer"].split(",")) <= set("ABCD")) and all(r["options_en"].get(k) for k in "ABCD") for r in rows)
        subjects = {r["subject"] for r in rows}
        assert subjects <= ({"physics", "chemistry"} if "physics" in name else {"botany", "zoology"})
    print("ok test_examgoal_files")


if __name__ == "__main__":
    test_clean_question_has_no_flags()
    test_damaged_text_is_flagged()
    test_blocks_and_style()
    test_files_are_drafts_and_importable()
    test_examgoal_files()
