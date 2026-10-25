"""Readable text for the three NEET-syllabus Chemistry chapters that are not in the current NCERT books.

p-Block Groups 13-14 (che11-x11) and p-Block Groups 15-18 (che12-x07) are in the NEET UG syllabus, but the rationalised
NCERT books dropped them, so the reading order had nothing to rank and their questions got no NCERT line. The NCERT
Exemplar still has both units (Class 11 unit 11 = keep511, Class 12 unit 7 = leep507): its problems and answers become
sections of those chapters here, about 20 problems each, ids che11-x11-s11.1, s11.2, ... (official NCERT material,
CLAUDE.md rule 6).

Practical chemistry (che12-x17, in the syllabus, no NCERT textbook) reads our study notes from the NCERT Laboratory
Manual (data/raw/lab_manual/*.md, one section per "## " block, ids che12-x17-s17.1, ...).

Input: data/processed/book_questions.jsonl (scripts/analysis/book_questions.py), data/raw/lab_manual/. Output:
data/processed/ncert_sections_extra_pc.jsonl, same fields as ncert_sections_pc.jsonl; ncert_pc_lines.py reads both.

usage: python3 scripts/data/exemplar_sections_pc.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"
LAB = ROOT / "data" / "raw" / "lab_manual"
EXTRA = {"che11-x11": ("keep511", 11, "p-Block Elements (Groups 13-14)"), "che12-x07": ("leep507", 7, "p-Block Elements (Groups 15-18)")}
PER_SECTION = 20


def build(units: list[dict]) -> list[dict]:
    rows = []
    for chapter, (book, unit, name) in EXTRA.items():
        items = [u["text"] for u in units if u.get("book") == book and u["kind"] == "exemplar"]
        for i in range(0, len(items), PER_SECTION):
            text = " ".join(t.strip().rstrip(".") + "." for t in items[i:i + PER_SECTION])
            n = i // PER_SECTION + 1
            rows.append({"id": f"{chapter}-s{unit}.{n}", "chapter_id": chapter, "number": f"{unit}.{n}",
                         "title": f"{name}: NCERT Exemplar problems {i + 1}-{min(i + PER_SECTION, len(items))}",
                         "words": len(text.split()), "text": text, "source": "ncert-exemplar"})
    return rows


def lab_sections(files: list[Path]) -> list[dict]:
    """One section of che12-x17 per '## Title' block of the lab-manual notes, numbered in file order."""
    rows = []
    for f in sorted(files):
        for block in re.split(r"(?m)^## ", f.read_text(encoding="utf-8"))[1:]:
            title, _, body = block.partition("\n")
            text = " ".join(body.split())
            n = len(rows) + 1
            rows.append({"id": f"che12-x17-s17.{n}", "chapter_id": "che12-x17", "number": f"17.{n}",
                         "title": f"Practical chemistry: {title.strip()}", "words": len(text.split()), "text": text,
                         "source": f"ncert-lab-manual-notes:{f.stem}"})
    return rows


def main() -> int:
    units = [json.loads(l) for l in open(P / "book_questions.jsonl", encoding="utf-8")]
    rows = build(units) + lab_sections(list(LAB.glob("*.md")) if LAB.exists() else [])
    with open(P / "ncert_sections_extra_pc.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"sections": len(rows), "words": sum(r["words"] for r in rows)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
