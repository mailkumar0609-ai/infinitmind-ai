"""Biology question -> ALL the NCERT lines it tests (not just one).

Why: about half of recent Biology questions are match-the-list, two-statement, assertion-reason or multi-statement
(A-E) questions; each packs 2-5 NCERT facts. question_lines.jsonl keeps one line per question (the primary link,
used by the app), so the reading-order backtest counted a match question as missed even when the student knew most of
its facts, and the models learned from one fact per question.

Each question is split into parts:
  match          "A. Rhizopus  I. Mushroom ..." rows paired by the correct option ("A-III, B-II, ...") -> "Rhizopus Bread mould"
  statements     "Statement I: ...", "Statement II: ...", "Assertion A: ...", "Reason R: ..."
  multi / order  "A. ...", "B. ..." items; for "which are correct" questions only the items in the correct option
                 (wrong items are often invented); for arrange-in-order questions every item
Each part (4+ words, or a match pair) is matched to its best NCERT line with the same scorer as line_links.py
(chapter of the question, other chapters x CROSS) and kept when it scores >= PART_MIN. Direct questions keep their
primary link only. A question's parts can share a line (counted once).

Output data/processed/question_lines_multi.jsonl {question_id, line_id, part, score, primary}
(primary = the question_lines.jsonl link; parts that land on it are merged into that row).

usage: python3 scripts/data/line_links_multi.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from line_links import P, Matcher, inputs, load_jsonl  # noqa: E402
from ncert_chunks import STOP_PHRASES  # noqa: E402

PART_MIN = 0.25
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6}
ROW = re.compile(r"^\s*\(?([A-F])[.)]\s+(.+?)\s{2,}\(?(VI|IV|V|I{1,3})[.)]\s+(.+?)\s*$")
ITEM = re.compile(r"^\s*\(?([A-Fa-f])[.)]\s+(.+?)\s*$")
STATEMENT = re.compile(r"(Statement[- ]?(?:I{1,2}|1|2)|Assertion(?: \(?A\)?)?|Reason(?: \(?R\)?)?)\s*[:\-–]\s*", re.I)


def parts(q: dict, key: str | None) -> list[str]:
    stem = q.get("stem_en") or ""
    rows = stem.split("\n")
    right = (q.get("options_en") or {}).get(key or "", "")
    # match the list: pair List I and List II through the correct option
    pairs = [m.groups() for r in rows if (m := ROW.match(r))]
    if len(pairs) >= 3:
        left = {a: t for a, t, _, _ in pairs}
        roman = {ROMAN[r]: t for _, _, r, t in pairs}
        out = []
        for a, r in re.findall(r"\b([A-F])\s*[-–(]\s*\(?(VI|IV|V|I{1,3})\)?", right):
            if a in left and ROMAN[r] in roman:
                out.append(f"{left[a]} {roman[ROMAN[r]]}")
        return out or [f"{a} {t}" for a, t in left.items()]
    # statements / assertion-reason
    bits = STATEMENT.split(stem)
    if len(bits) >= 5:
        texts = [bits[i + 1] for i in range(1, len(bits) - 1, 2)]
        return [re.split(r"In the light of|Choose the|In light of", t)[0].strip() for t in texts]
    # lettered items
    items = {m.group(1).upper(): m.group(2) for r in rows if (m := ITEM.match(r))}
    if len(items) >= 3:
        if re.search(r"arrange|sequence|order", stem, re.I):
            return list(items.values())
        chosen = set(re.findall(r"\b([A-F])\b", right))
        if chosen and chosen <= set(items):
            return [items[c] for c in sorted(chosen)]
        return list(items.values())
    return []


def build(lines, chunks, questions, chapter_of, answers, disputed, reviews, primary):
    m = Matcher(lines, chunks)
    out = []
    for qid in sorted(questions):
        ch = chapter_of.get(qid)
        main = primary.get(qid)
        rows = {}
        if main:
            rows[main] = {"question_id": qid, "line_id": main, "part": None, "score": None, "primary": True}
        if ch:
            key = None if qid in disputed else answers.get(qid)
            for p in parts(questions[qid], key if key not in (None, "-", "BONUS") else None):
                text = STOP_PHRASES.sub(" ", p).strip()
                if len(text.split()) < 2:
                    continue
                top = m.candidates(text, ch, k=1)
                if top and top[0][1] >= PART_MIN:
                    lid, s = top[0]
                    if lid in rows:
                        rows[lid]["part"] = rows[lid]["part"] or text[:120]
                    else:
                        rows[lid] = {"question_id": qid, "line_id": lid, "part": text[:120], "score": round(s, 4), "primary": False}
        out += rows.values()
    return out


def main() -> int:
    lines, chunks, questions, chapter_of, answers, disputed, reviews = inputs()
    primary = {r["question_id"]: r["line_id"] for r in load_jsonl(P / "question_lines.jsonl")}
    rows = build(lines, chunks, questions, chapter_of, answers, disputed, reviews, primary)
    with (P / "question_lines_multi.jsonl").open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    per_q = {}
    for r in rows:
        per_q[r["question_id"]] = per_q.get(r["question_id"], 0) + 1
    print(json.dumps({"rows": len(rows), "questions": len(per_q), "multi_line_questions": sum(v > 1 for v in per_q.values()),
                      "extra_lines": len(rows) - sum(1 for r in rows if r["primary"])}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
