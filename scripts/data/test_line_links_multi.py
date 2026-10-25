"""Tests for line_links_multi.parts. Run: python scripts/data/test_line_links_multi.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from line_links_multi import parts  # noqa: E402


def test_match_pairs_follow_the_key():
    q = {"stem_en": "Match List I with List II\nList I List II\nA. Rhizopus  I. Mushroom\nB. Ustilago  II. Smut fungus\n"
                    "C. Puccinia  III. Bread mould\nD. Agaricus  IV. Rust fungus\nChoose the correct answer:",
         "options_en": {"A": "A-III, B-II, C-IV, D-I", "B": "A-I, B-III, C-II, D-IV"}}
    assert parts(q, "A") == ["Rhizopus Bread mould", "Ustilago Smut fungus", "Puccinia Rust fungus", "Agaricus Mushroom"]
    print("ok test_match_pairs_follow_the_key")


def test_statements_and_items():
    q = {"stem_en": "Given below are two statements: Statement I: Parenchyma is living. Statement II: Gymnosperms lack "
                    "vessels. In the light of the above statements, choose the correct answer", "options_en": {}}
    assert parts(q, None) == ["Parenchyma is living.", "Gymnosperms lack vessels."]
    q = {"stem_en": "These are causes of biodiversity loss:\nA. Over exploitation\nB. Co-extinction\nC. Mutation\n"
                    "D. Habitat loss\nE. Migration\nChoose the correct option:", "options_en": {"D": "A, B and D only"}}
    assert parts(q, "D") == ["Over exploitation", "Co-extinction", "Habitat loss"]  # wrong items are not linked
    q = {"stem_en": "Arrange the stages in order:\nA. G2\nB. Cytokinesis\nC. S phase\nChoose", "options_en": {"A": "C, A, B"}}
    assert parts(q, "A") == ["G2", "Cytokinesis", "S phase"]
    assert parts({"stem_en": "Lecithin is an example of", "options_en": {"A": "Phospholipid"}}, "A") == []
    print("ok test_statements_and_items")


if __name__ == "__main__":
    test_match_pairs_follow_the_key()
    test_statements_and_items()
