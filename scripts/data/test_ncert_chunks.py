"""Tests for ncert_chunks.py. Run: python scripts/data/test_ncert_chunks.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ncert_chunks import MAX_WORDS, MIN_WORDS, build_chunks, chunk_section, link, question_text  # noqa: E402


def sent(n_words: int, w: str = "word") -> str:
    return " ".join([w] * (n_words - 1)) + " end."


def test_chunks_keep_whole_sentences():
    text = " ".join(sent(40, f"Alpha{i}") for i in range(10))  # 400 words, 10 sentences
    parts = chunk_section(text)
    assert " ".join(parts) == " ".join(text.split())
    assert all(p.endswith(".") for p in parts)
    assert all(len(p.split()) <= MAX_WORDS for p in parts)
    assert len(parts) >= 2
    print("ok test_chunks_keep_whole_sentences")


def test_short_tail_is_merged():
    parts = chunk_section(sent(150) + " " + sent(20, "Tail"))
    assert len(parts) == 1 or len(parts[-1].split()) >= MIN_WORDS
    print("ok test_short_tail_is_merged")


def test_ids_and_link():
    sections = [
        {"id": "c1-s1.1", "chapter_id": "c1", "number": "1.1", "title": "Mitochondria", "words": 0,
         "text": "Mitochondria are the sites of aerobic respiration. They produce cellular energy as ATP."},
        {"id": "c1-s1.2", "chapter_id": "c1", "number": "1.2", "title": "Ribosomes", "words": 0,
         "text": "Ribosomes are granular structures. They are the sites of protein synthesis."},
    ]
    chunks = build_chunks(sections)
    assert [c["id"] for c in chunks] == ["c1-s1.1-p1", "c1-s1.2-p1"]
    q = {"stem_en": "Which organelle is the site of protein synthesis?",
         "options_en": {"A": "Mitochondria", "B": "Ribosome", "C": "Lysosome", "D": "Golgi"}}
    assert "Ribosome" in question_text(q, "B") and "Mitochondria" not in question_text(q, "B")
    links = link(chunks, {"q1": q}, {"q1": {"chapter_id": "c1", "section_id": None}}, {"q1": "B"}, set())
    assert links[0]["chunk_id"] == "c1-s1.2-p1"
    # disputed key: stem + all options are used, never the stored key alone
    assert "Mitochondria" in question_text(q, None)
    print("ok test_ids_and_link")


if __name__ == "__main__":
    test_chunks_keep_whole_sentences()
    test_short_tail_is_merged()
    test_ids_and_link()
