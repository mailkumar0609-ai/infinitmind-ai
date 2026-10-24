"""Physics + Chemistry past-paper questions (2007–2025) -> data/processed/{physics,chemistry}_2007_2025.jsonl.

Input: the per-year parses made from the same source PDFs as the Biology questions
  (2007–2022 text PDFs: /home/claude/pyq/pc/parsed_0722.json; 2023–2025 scans, OCR: ocr_<year>.json).
Each paper's non-Biology questions sit in two fixed blocks; which block is Physics and which Chemistry was checked
per year by subject vocabulary (clear margins every year, see BLOCKS).

These PDFs are coaching "answers & solutions" files. Only the question and the answer letter are kept (rule 6:
no solutions). Formulas often do not survive text extraction (fractions split over lines, superscripts on their
own line, symbol fonts read as #/$/%, OCR noise), so every question gets quality flags; ANY flag -> needs_review.
All Physics/Chemistry questions are imported as draft (CLAUDE.md rule 1: no Physics/Chemistry screens yet).

usage: python3 scripts/extract/physics_chemistry.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = Path("/home/claude/pyq/pc")
OUT = ROOT / "data" / "processed"

PAPER = {2007: ("AIPMT", "prelims", None), 2008: ("AIPMT", "prelims", None), 2009: ("AIPMT", "prelims", None),
         2010: ("AIPMT", "prelims", None), 2011: ("AIPMT", "prelims", None), 2012: ("AIPMT", "prelims", "B"),
         2013: ("NEET", "main", None), 2014: ("AIPMT", "main", None), 2015: ("AIPMT", "main", "A"),
         2016: ("NEET", "phase1", "A"), 2017: ("NEET", "main", "A"), 2018: ("NEET", "main", "AA"),
         2019: ("NEET", "main", "P1"), 2020: ("NEET", "main", "E1"), 2021: ("NEET", "main", "M1"),
         2022: ("NEET", "main", "Q2"), 2023: ("NEET", "main", "E1"), 2024: ("NEET", "main", "Q1"),
         2025: ("NEET", "main", "45")}
# (first, last, subject) blocks; checked by vocabulary counts (physics vs chemistry words) for every year.
BLOCKS = {2007: [(1, 50, "physics"), (51, 100, "chemistry")], 2008: [(1, 50, "physics"), (51, 100, "chemistry")],
          2009: [(1, 50, "physics"), (151, 200, "chemistry")], 2010: [(1, 50, "physics"), (51, 100, "chemistry")],
          2011: [(1, 50, "physics"), (51, 100, "chemistry")], 2012: [(1, 50, "chemistry"), (151, 200, "physics")],
          2013: [(1, 45, "physics"), (46, 90, "chemistry")], 2014: [(1, 45, "physics"), (46, 90, "chemistry")],
          2015: [(1, 45, "chemistry"), (136, 180, "physics")], 2016: [(1, 45, "physics"), (46, 90, "chemistry")],
          2017: [(1, 45, "physics"), (46, 90, "chemistry")], 2018: [(1, 45, "physics"), (46, 90, "chemistry")],
          2019: [(1, 45, "physics"), (46, 90, "chemistry")], 2020: [(91, 135, "chemistry"), (136, 180, "physics")],
          2021: [(1, 50, "physics"), (51, 100, "chemistry")], 2022: [(1, 50, "physics"), (51, 100, "chemistry")],
          2023: [(1, 50, "physics"), (51, 100, "chemistry")], 2024: [(1, 50, "physics"), (51, 100, "chemistry")],
          2025: [(1, 45, "physics"), (46, 90, "chemistry")]}
# 2021–2024: Section B = last 15 of each 50-question subject block (answer any 10).
SECTION_B = {2021, 2022, 2023, 2024}

FIG = re.compile(r"\b(figure|fig\.|diagram|graph|circuit (shown|given)|shown (below|above|in)|given (below|above) (is|are)? ?(a|the)? ?(figure|graph|circuit|diagram)|as shown|following (figure|graph|circuit|diagram)|structure (given|shown))\b", re.I)
JUNKCH = re.compile(r"[-]|\(cid:\d+\)|[#$%]\s*[,)]|[©§¢®™¥]|[|\\]{1}\s*$", re.M)
SOL = re.compile(r"\s*(\bSol\s*[\.:]|\bSolution\s*:|\bHint\s*:).*$", re.S)
NOISE_LINE = re.compile(r"^(?:[\w′'.+\-−–=()]{1,3}\s+){2,}[\w′'.+\-−–=()]{1,3}$")  # "2 2 2", "3 2 3": split super/subscripts


BIO = re.compile(r"\b(hormone|enzyme|chromosome|gene\b|DNA|RNA|photosynth|plant|animal|species|cell wall|tissue|blood|kidney|liver|insect|flower|seed|pollen|bacteri|virus|protein synthesis|mitosis|meiosis|ecosystem|nephron)", re.I)
PHYS_CHEM = re.compile(r"\b(velocity|force|current|charge|field|energy|mass|wave|lens|mol|reaction|compound|acid|bond|ion|oxid|element|electron|atom|solution|metal|gas|heat|pressure|temperature)", re.I)
# Signs that a formula was broken by text extraction:
BROKEN = [
    (re.compile(r"(^|[\s=(,])\)\s?\d"), "minus sign read as ')' (symbol font)"),
    (re.compile(r"[=<>≤≥+×/−–-]\s*$"), "expression cut off at the end"),
    (re.compile(r"^\s*[,=<>≤≥+×/]"), "expression cut off at the start"),
    (re.compile(r"[A-Za-z][²³¹⁰⁴-⁹₀-₉]+\d+[–−-]"), "scrambled sub/superscripts"),
    (re.compile(r"\b(\d)\s+\1\s+\1\b"), "formula split over lines"),
    (re.compile(r"\b\d \d \d\b"), "formula split over lines"),
    (re.compile(r"\b(Na|K|H|Ca|Mg|Al|Fe|Cu|Zn|C|N|O|S|P)\s(SO|O|Cl|CO|NO|PO|H)\b"), "chemical formula lost its subscripts"),
    (re.compile(r"\b\d+ \d+\s?(N|V|A|m|s|J|W|Ω|ms)\b"), "number broken (√ or fraction lost?)"),
    (re.compile(r"[a-zA-Zα-ωπ][¹²³⁰-⁹]+[₀-₉]|[₀-₉][¹²³⁰-⁹]"), "scrambled sub/superscripts"),
]


def flags_of(stem: str, opts: dict, ocr: bool) -> list[str]:
    f = []
    text = stem + "\n" + "\n".join(opts.values())
    if len(BIO.findall(text)) >= 2 and len(PHYS_CHEM.findall(text)) <= 1:
        f.append("looks like a Biology question (wrong number matched?)")
    if re.match(r"^[a-z]", stem.strip()) and not re.match(r"^(a|an|if|in|the|which|what|when|for|at|on|two|one|three)\b", stem.strip()):
        f.append("starts mid-sentence (start of the question lost)")
    for part in [stem, *opts.values()]:
        for rx, why in BROKEN:
            if rx.search(part.strip()) and why not in f:
                f.append(why)
    if any(re.search(r"\s{2,}|\b(\w{1,2}\s){4,}", v) for v in opts.values()):
        f.append("option text broken up")
    if FIG.search(stem):
        f.append("needs a figure")
    if JUNKCH.search(text):
        f.append("symbol or OCR noise")
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    if sum(bool(NOISE_LINE.match(l)) or len(l) <= 2 for l in lines) >= 2:
        f.append("formula split over lines")
    if any(not v.strip() for v in opts.values()):
        f.append("empty option")
    elif len({v.strip().lower() for v in opts.values()}) < 4:
        f.append("two options are the same")
    if len(stem.strip()) < 12:
        f.append("stem too short")
    if any(len(v) > 400 for v in opts.values()) or len(stem) > 1500:
        f.append("text ran on (solution or next question mixed in)")
    if ocr:
        f.append("read by OCR from a scan")
    return f


def style_of(stem: str, opts: dict, fig: bool) -> str:
    if re.search(r"\bassertion\b", stem, re.I):
        return "assertion-reason"
    if re.search(r"\b(match|list[\s-]*i\b|column[\s-]*i\b)", stem, re.I):
        return "match-the-column"
    if re.search(r"\bstatements?\b", stem, re.I):
        return "statement-based"
    if fig:
        return "diagram"
    if all(re.fullmatch(r"[\s\d.,×x^−\-+/()°%a-zA-Zμ ]{1,25}", v or "") and re.search(r"\d", v or "") for v in opts.values()):
        return "numerical"
    return "direct"


def answer_letter(raw: str | None) -> tuple[str | None, str | None]:
    if raw is None:
        return None, "no answer in the source"
    r = raw.strip().upper().replace(" ", "")
    m = {"1": "A", "2": "B", "3": "C", "4": "D", "A": "A", "B": "B", "C": "C", "D": "D"}
    if r in m:
        return m[r], None
    if r in {"BONUS", "DROPPED", "*"}:
        return "BONUS", "source marks it bonus"
    return None, f"unclear answer in the source ({raw})"


def clean(s: str) -> str:
    s = SOL.sub("", s or "")
    s = re.sub(r"\s*-\s*\d{1,3}\s*-\s*$", "", s)  # page numbers like "- 42 -"
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\s*\n\s*", "\n", s).strip()
    return s


def subject_of(year: int, q: int) -> str | None:
    for lo, hi, subj in BLOCKS[year]:
        if lo <= q <= hi:
            return subj
    return None


def build() -> list[dict]:
    rows = []
    recs = json.load(open(SRC / "parsed_0722.json"))
    for y in (2023, 2024, 2025):
        for x in json.load(open(SRC / f"ocr_{y}.json")):
            if "error" in x:
                continue
            a, why = answer_letter(x["answer_raw"])
            if x.get("star"):
                why = "answer marked * in the source (more than one answer accepted?)"
                a = None
            recs.append({"year": y, "q_no": x["q_no"], "stem_en": x["stem"], "options_en": dict(zip("ABCD", x["options"])),
                         "answer": a, "answer_note": why, "page": x.get("page"), "ocr": True,
                         "answer_source": "Answer printed in the source PDF (scanned answers & solutions)"})
    seen = set()
    for r in recs:
        y, n = r["year"], r["q_no"]
        subj = subject_of(y, n)
        if subj is None or (y, n) in seen:
            continue
        seen.add((y, n))
        exam, paper, code = PAPER[y]
        stem = clean(r["stem_en"])
        opts = {k: clean(v) for k, v in r["options_en"].items()}
        ocr = bool(r.get("ocr"))
        fl = flags_of(stem, opts, ocr)
        ans = r.get("answer")
        if ans is None:
            fl.append(r.get("answer_note") or "no answer in the source")
        elif ans == "BONUS":
            fl.append("bonus / dropped question")
        fig = "needs a figure" in fl
        section = None
        if y in SECTION_B:
            first = BLOCKS[y][0][0] if subj == BLOCKS[y][0][2] else BLOCKS[y][1][0]
            section = "Section B" if n - first >= 35 else "Section A"
        conf = max(0.2, 0.95 - 0.2 * len([f for f in fl if f != "read by OCR from a scan"]) - (0.15 if ocr else 0))
        rows.append({
            "id": f"{y}_{exam}_{paper}_{code or 'X'}_q{n}", "source": "pyq", "year": y, "exam": exam, "paper": paper,
            "set_code": code, "q_no": n, "section": section or subj.capitalize(), "subject": subj,
            "stem_en": stem, "stem_hi": None, "options_en": opts, "options_hi": None,
            "answer": ans, "answer_source": r.get("answer_source"), "style": style_of(stem, opts, fig),
            "has_diagram": fig, "diagram_path": None, "extraction_confidence": round(conf, 2),
            "needs_review": bool(fl), "review_reason": "; ".join(fl) or None,
            "source_file": f"{y}_NEET_main.pdf", "page": r.get("page"), "status": "draft",
        })
    rows.sort(key=lambda r: (r["year"], r["q_no"]))
    return rows


def importable(r: dict) -> bool:
    """The database needs a stem and four option texts; nothing is invented to fill a gap."""
    return bool(r["stem_en"].strip()) and all(r["options_en"].get(k, "").strip() for k in "ABCD")


def main() -> int:
    everything = build()
    rows = [r for r in everything if importable(r)]
    with open(OUT / "physics_chemistry_not_imported.jsonl", "w", encoding="utf-8") as f:
        for r in everything:
            if not importable(r):
                f.write(json.dumps({"id": r["id"], "subject": r["subject"], "why": "empty stem or option",
                                    "review_reason": r["review_reason"]}, ensure_ascii=False) + "\n")
    for subj in ("physics", "chemistry"):
        with open(OUT / f"{subj}_2007_2025.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                if r["subject"] == subj:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
    expected = sum(hi - lo + 1 for b in BLOCKS.values() for lo, hi, _ in b)
    clean_n = sum(not r["needs_review"] for r in rows)
    print(json.dumps({"expected": expected, "extracted": len(everything), "importable": len(rows), "clean": clean_n,
                      "by_subject": Counter(r["subject"] for r in rows),
                      "flags": Counter(f for r in rows for f in (r["review_reason"] or "").split("; ") if f)}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
