"""Tests for ncert_lines.py. Run: python scripts/data/test_ncert_lines.py"""
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ncert_lines import assign_tiers, build_cards, build_lines, card_worthy, make_card, pick_term  # noqa: E402

CHUNKS = [
    {"id": "c1", "section_id": "s1", "chapter_id": "ch", "content": "Mitochondria are the sites of aerobic respiration. Short one. They produce ATP for the cell."},
    {"id": "c2", "section_id": "s2", "chapter_id": "ch", "content": "Ribosomes are the sites of protein synthesis in every cell."},
    {"id": "c3", "section_id": "s3", "chapter_id": "ch", "content": "Lysosomes are membrane bound vesicular structures formed by packaging."},
]


def test_lines_skip_short_sentences():
    lines = build_lines(CHUNKS)
    assert [l["id"] for l in lines] == ["c1-l1", "c1-l2", "c2-l1", "c3-l1"]
    assert lines[1]["text"] == "They produce ATP for the cell."
    print("ok test_lines_skip_short_sentences")


def test_tiers():
    lines = build_lines(CHUNKS)
    qlines = [{"question_id": "a", "line_id": "c1-l1"}, {"question_id": "b", "line_id": "c1-l1"}, {"question_id": "c", "line_id": "c2-l1"}]
    links = [{"chunk_id": "c1"}] * 8 + [{"chunk_id": "c2"}] * 2
    assign_tiers(lines, qlines, links, {"a": 2019, "b": 2024, "c": 2010})
    tier = {l["id"]: l["tier"] for l in lines}
    assert tier == {"c1-l1": "gold", "c1-l2": "high", "c2-l1": "core", "c3-l1": "rest"}, tier
    assert lines[0]["asked"] == 2 and lines[0]["last_asked"] == 2024
    print("ok test_tiers")


def test_cards():
    df = Counter({"plasmid": 5, "vector": 9, "recent": 7, "mesophyll": 3, "cells": 50})
    vocab = {"plasmid", "vector", "recent", "mesophyll", "cells"}
    assert pick_term("The plasmid is used as a vector.", df, vocab, set()) == "plasmid"
    assert pick_term("In recent years the method changed.", df, vocab, set()) is None  # everyday English
    assert pick_term("Bundle sheath and mesophyll cells.", df, set(), {"mesophyll"}) == "mesophyll"
    assert make_card("A plasmid is a vector. Plasmid DNA.", "plasmid") == {"prompt": "A _____ is a vector. _____ DNA.", "answer": "plasmid"}
    assert not card_worthy("Is this in keeping with the first law?")
    assert not card_worthy("They fix nitrogen Figure 2.2 A filamentous alga")
    print("ok test_cards")


def test_card_reviews():
    lines = [
        {"id": "x1", "tier": "gold", "text": "Plasmids are used as cloning vectors in recombinant DNA work."},
        {"id": "x2", "tier": "gold", "text": "Ribosomes are the sites of protein synthesis in the cell."},
        {"id": "x3", "tier": "high", "text": "Mitochondria are the sites of aerobic respiration in cells."},
        {"id": "x4", "tier": "high", "text": "Lysosomes are rich in hydrolytic enzymes such as lipases."},
    ]
    q = {"q": {"stem_en": "plasmids ribosomes mitochondria lysosomes vectors", "options_en": {"A": "plasmids ribosomes mitochondria lysosomes"}}}
    auto = {c["line_id"]: c["answer"] for c in build_cards(lines * 3, q)}  # repeat lines so terms pass the DF window
    rev = {"by": "rev", "cards": {
        "x1": {"verdict": "ok", "for_answer": auto["x1"]},
        "x2": {"verdict": "fix", "for_answer": auto["x2"], "answer": "protein synthesis"},
        "x3": {"verdict": "reject", "for_answer": auto["x3"]},
        "x4": {"verdict": "ok", "for_answer": "not-the-current-blank"},
    }}
    out = {c["line_id"]: c for c in build_cards(lines * 3, q, rev)}
    assert out["x1"]["check_ok"] is True and out["x1"]["checked_by"] == "rev"
    assert out["x2"]["answer"] == "protein synthesis" and "_____" in out["x2"]["prompt"] and out["x2"]["check_ok"] is True
    assert "x3" not in out
    assert out["x4"]["check_ok"] is None  # blank changed since the check -> unchecked
    print("ok test_card_reviews")


if __name__ == "__main__":
    test_lines_skip_short_sentences()
    test_tiers()
    test_cards()
    test_card_reviews()
