"""Tests for line_links.py. Run: python scripts/data/test_line_links.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from line_links import build, question_text  # noqa: E402

LINES = [
    {"id": "a-l1", "chunk_id": "a", "chapter_id": "ch1", "text": "Mitochondria are the sites of aerobic respiration in the cell."},
    {"id": "a-l2", "chunk_id": "a", "chapter_id": "ch1", "text": "Ribosomes are the sites of protein synthesis in the cytoplasm."},
    {"id": "b-l1", "chunk_id": "b", "chapter_id": "ch2", "text": "Golgi apparatus packages materials into secretory vesicles."},
    {"id": "b-l2", "chunk_id": "b", "chapter_id": "ch2", "text": "Lysosomes are membrane bound vesicles rich in hydrolytic enzymes."},
]
CHUNKS = {"a": LINES[0]["text"] + " " + LINES[1]["text"], "b": LINES[2]["text"] + " " + LINES[3]["text"]}
Q = {
    "q1": {"stem_en": "The site of aerobic respiration is", "options_en": {"A": "Ribosome", "B": "Mitochondria"}},
    "q2": {"stem_en": "Protein synthesis happens on", "options_en": {"A": "Ribosomes", "B": "Lysosomes"}},
    "q3": {"stem_en": "Secretory vesicles are formed by", "options_en": {"A": "Golgi apparatus", "B": "Nucleus"}},
    "q4": {"stem_en": "A removed topic", "options_en": {"A": "x", "B": "y"}},
}
CHAPTER = {"q1": "ch1", "q2": "ch1", "q3": "ch1", "q4": "ch9"}  # q3 tagged to the wrong chapter; ch9 has no lines
ANS = {"q1": "B", "q2": "A", "q3": "A", "q4": "A"}


def test_question_text_uses_correct_option_only():
    text = question_text(Q["q1"], "B")
    assert "Mitochondria" in text and "Ribosome" not in text
    assert "Ribosome" in question_text(Q["q1"], None)  # disputed key: all options
    print("ok test_question_text_uses_correct_option_only")


def test_links_cross_chapter_and_reviews():
    links, cands = build(LINES, CHUNKS, Q, CHAPTER, ANS, set(), {})
    got = {l["question_id"]: l["line_id"] for l in links}
    assert got["q1"] == "a-l1" and got["q2"] == "a-l2", got
    assert got["q3"] == "b-l1", got  # other chapters still compete (x CROSS)
    assert "q4" not in got and all(c["question_id"] != "q4" for c in cands)  # removed chapter: no link
    assert all(l["source"] == "auto" for l in links)

    reviews = {"q1": {"line_id": "a-l2", "by": "reviewer"}, "q2": {"line_id": None, "by": "reviewer"}}
    links, _ = build(LINES, CHUNKS, Q, CHAPTER, ANS, set(), reviews)
    got = {l["question_id"]: l for l in links}
    assert got["q1"]["line_id"] == "a-l2" and got["q1"]["source"] == "reviewer"
    assert "q2" not in got  # reviewed as "no NCERT line fits"
    print("ok test_links_cross_chapter_and_reviews")


if __name__ == "__main__":
    test_question_text_uses_correct_option_only()
    test_links_cross_chapter_and_reviews()
