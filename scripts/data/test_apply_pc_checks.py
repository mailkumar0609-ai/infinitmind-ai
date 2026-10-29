"""Tests for apply_pc_checks.py. Run: python scripts/data/test_apply_pc_checks.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from apply_pc_checks import NOTE, apply  # noqa: E402


def row(**kw):
    r = {"id": "2026_NEET_main_EG_q1", "subject": "physics", "section": "Physics", "stem_en": "If and denote",
         "options_en": {"A": "", "B": "2", "C": "3", "D": "4"}, "has_diagram": True, "diagram_path": None,
         "review_reason": "needs its figure (not stored yet); formulas typed from the page image by Claude (AI); "
                          "check against the paper; numbered as in the ExamGOAL file, not the original booklet",
         "extraction_confidence": 0.5, "answer": "B"}
    r.update(kw)
    return r


def check(**kw):
    c = {"id": "2026_NEET_main_EG_q1", "stem_en": "If μ₀ and ε₀ denote", "options_en": {"A": "1", "B": "2", "C": "3", "D": "4"},
         "subject": "physics", "figure": "public/diagrams/2026_NEET_main_EG_q1.png", "pass1": "fixed", "pass2": "agree"}
    c.update(kw)
    return c


def test_agreed_check_replaces_text_and_clears_text_flags():
    r = row()
    assert apply([r], {r["id"]: check()}) == 1
    assert r["stem_en"] == "If μ₀ and ε₀ denote" and r["options_en"]["A"] == "1"
    assert r["diagram_path"] == "diagrams/2026_NEET_main_EG_q1.png" and r["has_diagram"]
    # "check against the paper" was part of the typed-formula flag (split on ';' it stands alone) -> must not survive
    flags = [f.strip() for f in r["review_reason"].split(";")]
    assert flags[0] == NOTE and all(f.startswith("numbered as in") or f == NOTE for f in flags), flags


def test_answer_flags_are_kept_and_unagreed_checks_ignored():
    r = row(review_reason="symbol or OCR noise; source accepts more than one answer (A,C)")
    apply([r], {r["id"]: check(figure=None)})
    assert "more than one answer" in r["review_reason"] and not r["has_diagram"] and r["diagram_path"] is None
    r2 = row()
    assert apply([r2], {r2["id"]: check(pass2="disagree")}) == 0 and r2["stem_en"] == "If and denote"
    r3 = row()
    assert apply([r3], {r3["id"]: check(subject="biology")}) == 0


def test_idempotent():
    r = row()
    c = {r["id"]: check()}
    apply([r], c)
    first = dict(r)
    apply([r], c)
    assert r == first


if __name__ == "__main__":
    test_agreed_check_replaces_text_and_clears_text_flags()
    test_answer_flags_are_kept_and_unagreed_checks_ignored()
    test_idempotent()
    print("ok test_apply_pc_checks")
