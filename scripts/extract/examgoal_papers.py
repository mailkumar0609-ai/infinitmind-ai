"""Past-paper questions from the founder's ExamGOAL "PYQ PDF" files (uploaded 2026-10-24):
AIPMT 1988–2006 (19 papers), NEET 2026 and NEET 2026 re-exam.

Output
  data/processed/physics_chemistry_examgoal.jsonl  Physics + Chemistry, all 21 papers
  data/processed/biology_2026_main.jsonl          Biology of NEET 2026 (the re-exam's Biology was already in the database)

How the files were read (inputs under /home/claude/pyq/old, not in git)
  out/<paper>.json   every question's section (Biology / Chemistry / Physics / Out of syllabus), number, text lines and
                     page regions, plus the answer key printed at the end of the PDF (segment.py, PyMuPDF positions)
  tr/*.txt, trb/*.txt  These PDFs draw formulas as graphics, so the text layer has holes ("If and denote …"). Every
                     question whose area contains formula graphics (1,191 Physics/Chemistry + 46 Biology) was rendered
                     at 2.2× and typed in Unicode from the image by Claude (AI) — one line per question:
                     "<year>[R]-<no> ¦ stem ¦ A ¦ B ¦ C ¦ D", "#FIG" = the question needs its figure.
  Questions without formula graphics are taken from the text layer.

Numbering: ExamGOAL lists each paper subject by subject and drops questions it marks out of syllabus, so q_no is the
number in the ExamGOAL file, NOT the original booklet number. Paper ids therefore end in "_EG" (e.g.
1995_AIPMT_prelims_EG) and never collide with booklet-numbered papers already in the database.

Answers: the key printed in the ExamGOAL file (rule 5: kept as the source states it, not an official NTA/CBSE key;
"Scan QR" entries → no answer; two accepted answers → no single answer). Everything is imported as draft with
needs_review: CLAUDE.md rule 1 (no Physics/Chemistry screens) and the typed text must be checked against the paper.

usage: python3 scripts/extract/examgoal_papers.py
"""
from __future__ import annotations

import glob
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = Path("/home/claude/pyq/old")
OUT = ROOT / "data" / "processed"

OPT = re.compile(r"\(([A-D])\)\s*")
PLACEHOLDER = re.compile(r"\[(structure|graph|graphs)\]")
BIO = re.compile(r"\b(chargaff|adenine|thymine|guanine|cytosine|chromosome|photosynth|enzyme|hormone|kidney|liver|plant|animal|species|tissue|blood)\b", re.I)

# NEET 2026 Biology split, following the NCERT units NEET counts as Botany (plant diversity/structure/physiology/
# reproduction, cell & cell cycle, genetics & molecular basis, ecology); everything else is Zoology.
BOTANY_2026 = {1, 2, 3, 4, 6, 7, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32,
               34, 35, 37, 38, 39, 40, 41, 42, 45, 53, 65, 66, 70, 78, 83, 85, 86, 90}


def paper_of(stem: str) -> tuple[str, str, str, int]:
    """(paper id, exam, paper, year) for an input file stem like 1995_AIPMT_main / 2026_NEET_reexam."""
    y = int(stem[:4])
    if y <= 2006:
        return f"{y}_AIPMT_prelims_EG", "AIPMT", "prelims", y
    paper = "reexam" if "reexam" in stem else "main"
    return f"{y}_NEET_{paper}_EG", "NEET", paper, y


def plain(q: dict) -> tuple[str, list[str]] | None:
    """Stem + 4 options from the text layer (questions without formula graphics)."""
    lines = sorted(q["lines"], key=lambda l: (l["p"], l["y"], l["x"]))
    txt, prev = "", None
    for l in lines:
        t = l["t"].strip()
        key = (l["p"], round(l["y"]))
        txt += (" " if prev == key else ("\n" if txt else "")) + t
        prev = key
    marks = list(OPT.finditer(txt))
    seq = None
    for i in range(len(marks) - 3):
        if [m.group(1) for m in marks[i:i + 4]] == list("ABCD"):
            seq = marks[i:i + 4]
    if not seq:
        return None
    opts = [re.sub(r"\s+", " ", txt[m.end():(seq[i + 1].start() if i < 3 else len(txt))]).strip() for i, m in enumerate(seq)]
    stem = re.sub(r"[ \t]+", " ", txt[:seq[0].start()]).strip()
    return stem, opts


def load_typed() -> dict[str, dict]:
    typed = {}
    for f in sorted(glob.glob(str(SRC / "tr" / "t0*.txt"))) + sorted(glob.glob(str(SRC / "trb" / "b0*.txt"))):
        for line in open(f, encoding="utf-8"):
            line = line.rstrip("\n")
            if not line.strip():
                continue
            fig = line.startswith("#FIG ")
            parts = [p.strip() for p in (line[5:] if fig else line).split("¦")]
            if len(parts) != 6:
                raise ValueError(f"{f}: bad line {line[:60]}")
            typed[parts[0]] = {"stem": parts[1].replace("\\n", "\n"), "opts": parts[2:], "fig": fig}
    return typed


def answer_of(raw: str | None) -> tuple[str | None, str | None]:
    if raw is None:
        return None, "no answer in the source (key says 'Scan QR')"
    if raw in ("A", "B", "C", "D"):
        return raw, None
    if re.fullmatch(r"[A-D](,[A-D])+", raw):
        return None, f"source accepts more than one answer ({raw})"
    return None, f"unclear answer in the source ({raw})"


def style_of(stem: str, fig: bool) -> str:
    if re.search(r"\bassertion\b", stem, re.I):
        return "assertion-reason"
    if re.search(r"\bmatch\b|list[\s-]*i\b", stem, re.I):
        return "match-the-column"
    if re.search(r"\bstatements?\b", stem, re.I):
        return "statement-based"
    if fig:
        return "diagram"
    return "direct"


def build() -> tuple[list[dict], list[dict], list[str]]:
    typed = load_typed()
    real_pics = json.load(open(SRC / "real_pics.json"))
    pc, bio, skipped = [], [], []
    for f in sorted(glob.glob(str(SRC / "out" / "*.json"))):
        stem_ = os.path.basename(f)[:-5]
        pid, exam, paper, year = paper_of(stem_)
        tag = f"{year}{'R' if 'reexam' in stem_ else ''}"
        d = json.load(open(f))
        for q in d["questions"]:
            sec = q["section"]
            if sec not in ("Physics", "Chemistry") and not (sec == "Biology" and stem_ == "2026_NEET_main"):
                continue
            k = f"{tag}-{q['n']}"
            if k in typed:
                s, o, fig, how = typed[k]["stem"], typed[k]["opts"], typed[k]["fig"], "typed"
            else:
                r = plain(q)
                if not r:
                    skipped.append(k)
                    continue
                (s, o), fig, how = r, False, "text"
            pics = real_pics.get(f"{stem_}|{q['n']}", 0)
            fig = fig or pics > 0 or bool(PLACEHOLDER.search(s + " ".join(o)))
            flags = []
            if fig:
                flags.append("needs its figure (not stored yet)")
            if how == "typed":
                flags.append("formulas typed from the page image by Claude (AI); check against the paper")
            if any(not x for x in o) or not s:
                flags.append("empty stem or option")
            ans, why = answer_of(d["key"].get(str(q["n"])))
            if why:
                flags.append(why)
            if sec != "Biology" and len(BIO.findall(s)) >= 2:
                flags.append("looks like a Biology question")
            flags.append("numbered as in the ExamGOAL file, not the original booklet")
            subj = sec.lower() if sec != "Biology" else ("botany" if q["n"] in BOTANY_2026 else "zoology")
            row = {
                "id": f"{pid}_q{q['n']}", "source": "pyq", "year": year, "exam": exam, "paper": paper, "set_code": None,
                "q_no": q["n"], "section": sec, "subject": subj, "stem_en": s, "stem_hi": None,
                "options_en": dict(zip("ABCD", o)), "options_hi": None, "answer": ans,
                "answer_source": "Answer key printed in the ExamGOAL PYQ PDF (not an official NTA/CBSE key)",
                "style": style_of(s, fig), "has_diagram": fig, "diagram_path": None,
                "extraction_confidence": 0.9 if how == "text" and not fig else (0.8 if not fig else 0.5),
                "needs_review": True, "review_reason": "; ".join(flags), "source_file": f"{stem_}.pdf",
                "page": q["page"], "status": "draft",
            }
            (bio if sec == "Biology" else pc).append(row)
    return pc, bio, skipped


def main() -> int:
    pc, bio, skipped = build()
    for name, rows in (("physics_chemistry_examgoal.jsonl", pc), ("biology_2026_main.jsonl", bio)):
        rows = [r for r in rows if r["stem_en"] and all(r["options_en"].values())]
        with open(OUT / name, "w", encoding="utf-8") as f:
            for r in sorted(rows, key=lambda r: (r["year"], r["paper"], r["q_no"])):
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({
        "physics_chemistry": len(pc), "by_subject": Counter(r["subject"] for r in pc),
        "by_year": dict(sorted(Counter(f"{r['year']}{'R' if r['paper'] == 'reexam' else ''}" for r in pc).items())),
        "biology_2026_main": len(bio), "biology_split": Counter(r["subject"] for r in bio),
        "with_figure": sum(r["has_diagram"] for r in pc + bio), "no_answer": sum(r["answer"] is None for r in pc + bio),
        "typed_from_image": sum("typed" in r["review_reason"] for r in pc + bio), "skipped": skipped,
    }, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
