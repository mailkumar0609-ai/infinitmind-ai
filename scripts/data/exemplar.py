"""NCERT Exemplar Problems (Biology, Class XI and XII) -> multiple-choice questions with NCERT's own answers.

Input:  data/raw/exemplar/keep401-422.pdf (XI chapters), keep423.pdf (XI answers),
        leep401-416.pdf (XII chapters), leep417.pdf (XII answers)  — official NCERT publications (rule 6).
Output: data/processed/exemplar_questions.jsonl, one row per MCQ:
  {id, book_class, ex_chapter, chapter_id, in_syllabus, q_no, stem, options{A-D}, answer, needs_figure, ref, problems}

Exemplar follows the OLD chapter list. EX_TO_CHAPTER maps each Exemplar chapter to today's NCERT chapter id; the
six chapters removed from NCERT (and NEET) map to their "x" ids and get in_syllabus = false, so they never reach
students. Answers come only from the official answer chapter (rule 5: never guessed). A question is usable only if
it parsed into a stem + 4 distinct options, has an official answer, and does not need a figure we cannot show;
otherwise `problems` says why.

The parser accepts only the NEXT expected question number and the NEXT option letter, so page numbers, running
headers and roman-numbered statements inside a question cannot be mistaken for questions or options.

usage: python3 scripts/data/exemplar.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "exemplar"
OUT = ROOT / "data" / "processed" / "exemplar_questions.jsonl"

# Exemplar chapter number -> current NCERT chapter id (None never happens; removed chapters use their x-ids).
EX_TO_CHAPTER = {
    11: {1: "bio11-ch01", 2: "bio11-ch02", 3: "bio11-ch03", 4: "bio11-ch04", 5: "bio11-ch05", 6: "bio11-ch06",
         7: "bio11-ch07", 8: "bio11-ch08", 9: "bio11-ch09", 10: "bio11-ch10", 11: "bio11-x11", 12: "bio11-x12",
         13: "bio11-ch11", 14: "bio11-ch12", 15: "bio11-ch13", 16: "bio11-x16", 17: "bio11-ch14", 18: "bio11-ch15",
         19: "bio11-ch16", 20: "bio11-ch17", 21: "bio11-ch18", 22: "bio11-ch19"},
    12: {1: "bio12-x01", 2: "bio12-ch01", 3: "bio12-ch02", 4: "bio12-ch03", 5: "bio12-ch04", 6: "bio12-ch05",
         7: "bio12-ch06", 8: "bio12-ch07", 9: "bio12-x09", 10: "bio12-ch08", 11: "bio12-ch09", 12: "bio12-ch10",
         13: "bio12-ch11", 14: "bio12-ch12", 15: "bio12-ch13", 16: "bio12-x16"},
}
FILES = {11: ("keep4{:02d}.pdf", "keep423.pdf"), 12: ("leep4{:02d}.pdf", "leep417.pdf")}
LABELS = ["A", "B", "C", "D"]

MCQ_START = re.compile(r"MULTIPLE[\s-]*CHOICE\s+QUESTIONS", re.I)
MCQ_END = re.compile(r"^(VERY\s+SHORT|SHORT\s+ANSWER|LONG\s+ANSWER)", re.I)
Q_START = re.compile(r"^(\d{1,2})\s*[.)]\s*(.*)$")
OPT_START = re.compile(r"^\(?([a-d])\s*[.,)]\s*(.*)$")  # "b," is a typo in the book
JUNK = [
    re.compile(r"^\d+$"),                      # page numbers
    re.compile(r"^\d{4}-\d{2}$"),              # "2025-26"
    re.compile(r"^\d{1,2}/\d{1,2}/\d{4}$"),    # print dates
    re.compile(r"^BIOLOGY,?\s*EXEMPLAR PROBLEMS$", re.I),
    re.compile(r"^(UNIT|CHAPTER)\b"),
    re.compile(r"^Options\s*:?$", re.I),
]
FIGURE = re.compile(r"\b(figure|fig\.|diagram|labell?ed|shown (below|above|in)|given (below|above) (figure|diagram))\b", re.I)


def page_text(path: Path) -> str:
    import pymupdf  # noqa: PLC0415 — heavy import only when a PDF is read

    with pymupdf.open(path) as d:
        return "\n".join(p.get_text() for p in d)


def is_junk(line: str) -> bool:
    if any(j.search(line) for j in JUNK):
        return True
    letters = [c for c in line if c.isalpha()]
    words = re.findall(r"[A-Za-z]+", line)
    # running headers are capitals only and several real words ("CELL : THE UNIT OF LIFE"); a base sequence
    # ("5' - A T G A A T G - 3'") is capitals too, but its "words" are single letters
    return (len(letters) >= 6 and not any(c.islower() for c in letters) and len(line.split()) >= 2
            and sum(len(w) >= 3 for w in words) >= 2)


def clean(s: str) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    return re.sub(r"\s+([,.;:?)])", r"\1", s)


def parse_mcqs(text: str) -> list[dict]:
    """MCQs of one chapter: [{q_no, stem, options{A-D}}] in order."""
    m = MCQ_START.search(text)
    if not m:
        return []
    out: list[dict] = []
    cur = None
    part = None  # "stem" or option label
    for line in _lines(text[m.end():]):
        if MCQ_END.search(line):
            break
        # a number-only line right after an empty option label is the option ("5", "100"), not a page number
        if cur is not None and part in LABELS and not cur["options"][part] and re.fullmatch(r"[\d.]+", line):
            cur["options"][part] = line
            continue
        if is_junk(line):
            continue
        q = Q_START.match(line)
        if q and int(q.group(1)) == _next_q(out, cur):
            if cur:
                out.append(cur)
            cur = {"q_no": int(q.group(1)), "stem": q.group(2), "options": {}}
            part = "stem"
            continue
        o = OPT_START.match(line)
        if cur is not None and o and LABELS.index(o.group(1).upper()) == len(cur["options"]):
            part = o.group(1).upper()
            cur["options"][part] = o.group(2)
            continue
        if cur is None:
            continue
        if part == "stem":
            cur["stem"] += " " + line
        else:
            cur["options"][part] += " " + line
    if cur:
        out.append(cur)
    for x in out:
        x["stem"] = clean(x["stem"])
        x["options"] = {k: clean(v) for k, v in x["options"].items()}
    return out


INLINE_OPT = re.compile(r"(?:^|\s)\(?([a-d])[.)](?=\s|$)")


def _lines(text: str):
    """Non-empty lines; a line holding several options in order ("a. 12 b. 18 c. 36") is split into one per option."""
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        marks = [(mm.start(1) - (1 if line[mm.start(1) - 1 : mm.start(1)] == "(" else 0), mm.group(1)) for mm in INLINE_OPT.finditer(line)]
        letters = [l for _, l in marks]
        if len(marks) >= 2 and letters == [chr(ord(letters[0]) + i) for i in range(len(letters))]:
            if marks[0][0] > 0:
                yield line[: marks[0][0]].strip()
            for i, (pos, _) in enumerate(marks):
                end = marks[i + 1][0] if i + 1 < len(marks) else len(line)
                yield line[pos:end].strip()
        else:
            yield line


def _next_q(out: list[dict], cur: dict | None) -> int:
    return (cur["q_no"] if cur else (out[-1]["q_no"] if out else 0)) + 1


def parse_answers(text: str) -> dict[int, dict[int, str]]:
    """{exemplar chapter: {question no: 'A'..'D'}} from the official answer chapter."""
    out: dict[int, dict[int, str]] = {}
    parts = re.split(r"(?i)chapter\s+(\d+)\s*:", text)
    for i in range(1, len(parts) - 1, 2):
        ch = int(parts[i])
        out[ch] = {int(n): a.upper() for n, a in re.findall(r"(?<![\d/])(\d{1,2})\s*-\s*([a-d])\b", parts[i + 1])}
    return out


def problems_of(q: dict, answer: str | None) -> list[str]:
    p = []
    opts = q["options"]
    if len(opts) != 4 or any(not opts.get(k) for k in LABELS):
        p.append("options did not parse")
    elif len({o.strip() for o in opts.values()}) < 4:  # case matters ("TT and Tt" vs "Tt and Tt")
        p.append("two options are the same")
    if re.search(r"(?:^|\s)\(?e[.)]\s*\S*$", opts.get("D", "")):
        p.append("has a fifth option")
    if len(q["stem"]) < 10:
        p.append("stem too short")
    if answer is None:
        p.append("no official answer")
    if FIGURE.search(q["stem"]):
        p.append("needs a figure")
    return p


def build() -> list[dict]:
    rows = []
    for cls, (pat, ans_file) in FILES.items():
        answers = parse_answers(page_text(RAW / ans_file))
        for ex_ch, chapter_id in EX_TO_CHAPTER[cls].items():
            qs = parse_mcqs(page_text(RAW / pat.format(ex_ch)))
            key = answers.get(ex_ch, {})
            for q in qs:
                a = key.get(q["q_no"])
                probs = problems_of(q, a)
                if len(key) and len(key) != len(qs):
                    probs.append(f"chapter has {len(qs)} parsed questions but {len(key)} answers")
                rows.append({
                    "id": f"ex{cls}-c{ex_ch:02d}-q{q['q_no']:02d}",
                    "book_class": cls,
                    "ex_chapter": ex_ch,
                    "chapter_id": chapter_id,
                    "in_syllabus": "-x" not in chapter_id,
                    "q_no": q["q_no"],
                    "stem": q["stem"],
                    "options": q["options"],
                    "answer": a,
                    "needs_figure": "needs a figure" in probs,
                    "ref": f"NCERT Exemplar Problems Biology Class {'XI' if cls == 11 else 'XII'}, Chapter {ex_ch}, MCQ {q['q_no']}",
                    "problems": probs,
                })
    return rows


def main() -> int:
    rows = build()
    with open(OUT, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    usable = [r for r in rows if r["in_syllabus"] and not r["problems"]]
    print(json.dumps({"questions": len(rows), "in_syllabus": sum(r["in_syllabus"] for r in rows), "usable": len(usable),
                      "problems": Counter(p for r in rows if r["in_syllabus"] for p in r["problems"])}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
