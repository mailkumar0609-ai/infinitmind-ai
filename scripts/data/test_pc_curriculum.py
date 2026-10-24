"""Checks on the Physics + Chemistry concept map, sections and checked tags.
Run: python scripts/data/test_pc_curriculum.py (also run by scripts/pipeline/run_pipeline.py)."""
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ncert_pc_concepts import CHAPTERS, REMOVED_CONCEPTS, concept_id  # noqa: E402

P = Path(__file__).resolve().parents[2] / "data" / "processed"
KNOWN_GAPS = {("phy11-ch05", "5.3"), ("phy11-ch07", "7.1"), ("phy11-ch07", "7.3"), ("phy11-ch07", "7.7"),
              ("phy11-ch11", "11.7"), ("phy12-ch02", "2.1"), ("phy12-ch02", "2.16"), ("phy12-ch03", "3.11"), ("che11-ch03", "3.1")}
CHAPTER_ID = re.compile(r"^(phy|che)1[12]-(ch|x)\d\d$")


def load_jsonl(path):
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()] if path.exists() else []


def concept_ids():
    return {concept_id(ch[0], c[0]) for ch in CHAPTERS for c in ch[6]}


def test_concept_map():
    ids = [ch[0] for ch in CHAPTERS]
    assert len(ids) == len(set(ids)), "duplicate chapter id"
    for ch, subj, cls, no, name, _cur, cs in CHAPTERS:
        assert CHAPTER_ID.match(ch), ch
        assert ch.startswith({"physics": "phy", "chemistry": "che"}[subj] + str(cls)), ch
        assert name and cs, ch
        slugs = [c[0] for c in cs]
        assert len(slugs) == len(set(slugs)), f"duplicate concept in {ch}"
        for slug, cname, rx, secs in cs:
            re.compile(rx)  # every keyword regex compiles
            assert cname and all(re.fullmatch(r"\d+(\.\d+)*", s) for s in secs), (ch, slug)
    # chapter numbers are unique within a book (class + subject), x-chapters included
    nums = Counter((subj, cls, no) for _ch, subj, cls, no, *_ in CHAPTERS)
    assert all(n == 1 for n in nums.values()), [k for k, n in nums.items() if n > 1]
    assert REMOVED_CONCEPTS <= concept_ids()
    print("ok test_concept_map")


def test_sections_cover_concepts():
    sections = load_jsonl(P / "ncert_sections_pc.jsonl")
    if not sections:
        print("skip test_sections_cover_concepts (no sections file)")
        return
    assert len({s["id"] for s in sections}) == len(sections), "duplicate section id"
    have = {(s["chapter_id"], s["number"]) for s in sections}
    found = lambda ch, n: any(c == ch and (x == n or x.startswith(n + ".")) for c, x in have)  # noqa: E731
    # Every concept that names NCERT sections has at least one of them in the text (some numbers are missed by the
    # heading splitter or merged into the section before; KNOWN_GAPS lists those, so a new gap fails the test).
    empty, gaps = [], set()
    for ch, *_rest, cs in CHAPTERS:
        for slug, _n, _rx, secs in cs:
            if secs and not any(found(ch, n) for n in secs):
                empty.append((ch, slug))
            gaps |= {(ch, n) for n in secs if not found(ch, n)}
    assert not empty, f"concepts with none of their sections in the NCERT text: {empty[:5]}"
    assert gaps <= KNOWN_GAPS, f"new missing sections: {sorted(gaps - KNOWN_GAPS)[:5]}"
    print("ok test_sections_cover_concepts")


def test_tags_are_known_and_checked():
    reviews = json.loads((P / "pc_tag_reviews.json").read_text(encoding="utf-8"))
    known = concept_ids()
    assert set(reviews.values()) <= known, sorted(set(reviews.values()) - known)[:5]
    tags = load_jsonl(P / "pc_tags.jsonl")
    if tags:
        for t in tags:
            cid = t["concepts"][0][0]
            assert cid in known and cid.startswith(t["chapter_id"] + "-"), t["id"]
            assert t["chapter_id"].startswith({"physics": "phy", "chemistry": "che"}[t["subject"]]), t["id"]
        unchecked = [t["id"] for t in tags if t["source"] != "review"]
        assert not unchecked, f"{len(unchecked)} Physics/Chemistry tags not checked, e.g. {unchecked[:3]}"
    print("ok test_tags_are_known_and_checked")


if __name__ == "__main__":
    test_concept_map()
    test_sections_cover_concepts()
    test_tags_are_known_and_checked()
