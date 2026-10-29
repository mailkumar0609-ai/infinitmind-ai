"""Tests for scripts/data/exemplar_bank.py.  usage: python3 scripts/data/test_exemplar_bank.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exemplar_bank import P, build, style_of, usable  # noqa: E402

OPTS = {"A": "Lysosome", "B": "Ribosome", "C": "Mitochondrion", "D": "Golgi body"}


def row(i, **kw):
    r = {"id": f"ex11-c08-q{i:02d}", "chapter_id": "bio11-ch08", "in_syllabus": True, "problems": [], "answer": "C",
         "q_no": i, "stem": "Which organelle is the site of aerobic respiration?", "options": OPTS, "ref": "ref"}
    r.update(kw)
    return r


def test_usable_filters():
    rows = [row(1), row(2, in_syllabus=False, chapter_id="bio11-x11"), row(3, problems=["needs a figure"]),
            row(4, answer=None), row(5)]
    assert [r["id"] for r in usable(rows, {"ex11-c08-q05": "beyond NCERT"})] == ["ex11-c08-q01"]
    print("ok test_usable_filters")


def test_style():
    assert style_of("Match the following list of bacteria and their products") == "match-the-column"
    assert style_of("Which of the following statements is correct?") == "statement-based"
    assert style_of("Identify the infectious diseases. i. Cancer ii. Influenza iii. Allergy") == "multi-statement"
    assert style_of("The first genetic material could be:") == "direct"
    print("ok test_style")


def test_links_to_the_right_line():
    lines = [{"id": "L1", "chapter_id": "bio11-ch08", "chunk_id": "c1", "text": "Mitochondria are the sites of aerobic respiration."},
             {"id": "L2", "chapter_id": "bio11-ch08", "chunk_id": "c1", "text": "Ribosomes are the sites of protein synthesis."},
             {"id": "L3", "chapter_id": "bio11-ch08", "chunk_id": "c2", "text": "Lysosomes are rich in hydrolytic enzymes."}]
    out = build([row(1)], {"dropped": {}}, lines, {"c1": "cell organelles", "c2": "vesicles"})
    assert out[0]["line_id"] == "L1" and out[0]["answer"] == "C" and out[0]["style"] == "direct"
    print("ok test_links_to_the_right_line")


def test_bank_file_is_consistent():
    """The committed bank: official answers only, live chapters only, nothing the review dropped, unique ids."""
    bank_path = P / "exemplar_bank.jsonl"
    if not bank_path.exists():
        return
    bank = [json.loads(x) for x in bank_path.open(encoding="utf-8") if x.strip()]
    dropped = json.loads((P / "exemplar_reviews.json").read_text(encoding="utf-8"))["dropped"]
    assert len({b["id"] for b in bank}) == len(bank)
    from exemplar_bank import NEET_X
    assert all(b["answer"] in "ABCD" and ("-x" not in b["chapter_id"] or b["chapter_id"] in NEET_X) and b["id"] not in dropped for b in bank)
    assert all(set(b["options"]) == set("ABCD") for b in bank)
    print("ok test_bank_file_is_consistent")


if __name__ == "__main__":
    test_usable_filters()
    test_style()
    test_links_to_the_right_line()
    test_bank_file_is_consistent()
