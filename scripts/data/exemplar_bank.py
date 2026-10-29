"""Exemplar question bank: the checked NCERT Exemplar MCQs students may practise, each linked to its NCERT line.

Input:  data/processed/exemplar_questions.jsonl  (scripts/data/exemplar.py, from the official NCERT PDFs)
        data/processed/exemplar_reviews.json     {"by", "note", "dropped": {id: reason}} — questions read against
                                                  current NCERT by Claude (AI), not a teacher
        data/processed/ncert_chunks.jsonl        (NCERT lines, same ids as ncert_lines.jsonl)
Output: data/processed/exemplar_bank.jsonl, one row per question that may go live:
  {id, chapter_id, q_no, stem, options{A-D}, answer, style, ref, line_id, score, margin}

A question goes into the bank only if its chapter is still in the syllabus, it parsed cleanly with NCERT's own
answer (rule 5: never guessed), needs no figure, and the review did not drop it. Answers are NCERT's official
Exemplar answers, so these questions are approved without the generated-content quality gate (rule 4 covers only
generated content) and are never auto-withdrawn.

Exemplar is NOT a past paper: it never feeds tiers, line reading order or forecasts. Those use only
question_lines.jsonl (past papers). Its links go to their own file, exemplar_bank.jsonl.

usage: python3 scripts/data/exemplar_bank.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from line_links import MIN_SCORE, Matcher, load_jsonl, question_text  # noqa: E402
from ncert_lines import build_lines  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"
OUT = P / "exemplar_bank.jsonl"


def style_of(stem: str) -> str:
    if re.search(r"\bmatch\b", stem, re.I):
        return "match-the-column"
    if re.search(r"(?:^|\s)(i|ii|iii|iv)[.)]\s", stem):
        return "multi-statement"
    if re.search(r"\bstatements?\b", stem, re.I):
        return "statement-based"
    return "direct"


def usable(rows: list[dict], dropped: dict[str, str]) -> list[dict]:
    return [r for r in rows if r["in_syllabus"] and not r["problems"] and r["answer"] and r["id"] not in dropped]


def build(rows: list[dict], reviews: dict, lines: list[dict], chunks: dict[str, str]) -> list[dict]:
    m = Matcher(lines, chunks)
    out = []
    for r in usable(rows, reviews.get("dropped", {})):
        q = {"stem_en": r["stem"], "options_en": r["options"]}
        top = m.candidates(question_text(q, r["answer"]), r["chapter_id"])
        best = top[0] if top and top[0][1] >= MIN_SCORE else None
        margin = top[0][1] - top[1][1] if len(top) > 1 else (top[0][1] if top else 0.0)
        out.append({
            "id": r["id"], "chapter_id": r["chapter_id"], "q_no": r["q_no"], "stem": r["stem"], "options": r["options"],
            "answer": r["answer"], "style": style_of(r["stem"]), "ref": r["ref"],
            "line_id": best[0] if best else None,
            "score": round(best[1], 4) if best else None,
            "margin": round(margin, 4) if best else None,
        })
    return out


# Physics/Chemistry chapters that are NEET syllabus though not in today's NCERT book (exemplar_pc.NEET_X)
NEET_X = {"che11-x11", "che12-x07"}


def main() -> int:
    rows = load_jsonl(P / "exemplar_questions.jsonl")
    reviews = json.loads((P / "exemplar_reviews.json").read_text(encoding="utf-8"))
    raw = load_jsonl(P / "ncert_chunks.jsonl")
    bank = build(rows, reviews, build_lines(raw), {c["id"]: c["content"] for c in raw})
    # Physics + Chemistry (scripts/data/exemplar_pc.py): only questions whose text came out exactly (no formulas)
    pc_path = P / "exemplar_questions_pc.jsonl"
    if pc_path.exists():
        raw_pc = load_jsonl(P / "ncert_chunks_pc.jsonl")
        bank += build(load_jsonl(pc_path), reviews, load_jsonl(P / "ncert_lines_pc.jsonl"), {c["id"]: c["content"] for c in raw_pc})
    with OUT.open("w", encoding="utf-8") as f:
        for b in bank:
            f.write(json.dumps(b, ensure_ascii=False) + "\n")
    print(json.dumps({"questions": len(rows), "bank": len(bank), "linked": sum(b["line_id"] is not None for b in bank),
                      "dropped_by_review": len(reviews.get("dropped", {}))}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
