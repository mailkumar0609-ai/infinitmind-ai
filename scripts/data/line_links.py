"""Question -> NCERT line links, version 2 (replaces the two-step passage-then-line TF-IDF link for line work).

Why: the old link first picked a passage, then the most similar line inside it, so a wrong passage forced a wrong
line (hand check: ~1 in 6 repeat links wrong). Here every line of the question's chapter competes directly.

Score for a line = W_WORD * word TF-IDF (1-2 grams) + W_CHAR * character TF-IDF (3-5 grams, catches spelling and
plural variants) + W_CTX * TF-IDF of the line's whole passage (context), against the question text:
stem + correct option(s) twice. Wrong options are left out (they pull the match towards the distractor's line).
Exam boilerplate ("Match List I…", "Given below are two statements…") is removed. Disputed keys -> stem + all options.
Every chapter competes; lines outside the question's tagged chapter are scored x CROSS (tags can name a neighbouring
chapter, e.g. polysome questions tagged to Molecular Basis while NCERT has it in The Cell). A question whose tagged
chapter has no NCERT lines (removed from the syllabus) gets no link.
Settings chosen on 73 hand-labelled questions and confirmed on 40 more (line_link_gold_sample.json, labelled by
Claude, not a teacher): exact-line accuracy 71% -> 79% (tuning) and 62% -> 70% (fresh sample) vs the old link.

Reviews: data/processed/line_link_reviews.json {question_id: {"line_id": id | null, "by": "...", "note": "..."}}
overrides the automatic choice (null = no NCERT line fits, e.g. removed topic). Every output row says where it
came from: "auto" or the reviewer.

Outputs data/processed/question_lines.jsonl {question_id, line_id, score, margin, source}
and line_link_candidates.jsonl (top 5 per question, for review).

Pipeline order: ncert_chunks.py -> line_links.py (this) -> ncert_lines.py (tiers + cards from these links)
-> scripts/forecast/line_forecast.py (reading order). ncert_lines.py never rewrites question_lines.jsonl.

usage: python3 scripts/data/line_links.py
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ncert_chunks import STOP_PHRASES, disputed_ids  # noqa: E402
from ncert_lines import build_lines  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"
W_WORD, W_CHAR, W_CTX = 0.6, 0.4, 0.2
CROSS = 0.8           # other chapters compete at 80%
MIN_SCORE = 0.12      # below this no line is trusted
TOP_K = 5


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()]


def question_text(q: dict, key: str | None) -> str:
    stem = q.get("stem_en") or ""
    opts = q.get("options_en") or {}
    right = [x for x in (key or "").split(",") if x in opts]
    if right:
        text = " ".join([stem] + [opts[x] for x in right] * 2)
    else:
        text = stem + " " + " ".join(opts.values())
    return STOP_PHRASES.sub(" ", text)


class Matcher:
    def __init__(self, lines: list[dict], chunks: dict[str, str]):
        self.lines = lines
        texts = [l["text"] for l in lines]
        self.wv = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2)).fit(texts)
        self.cv = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=2).fit(texts)
        self.Xw, self.Xc = self.wv.transform(texts), self.cv.transform(texts)
        ctx = [chunks.get(l["chunk_id"], l["text"]) for l in lines]
        self.Xx = self.wv.transform(ctx)
        self.chapter = np.array([l["chapter_id"] for l in lines])
        self.chapters = set(self.chapter)

    def candidates(self, text: str, chapter: str, k: int = TOP_K) -> list[tuple[str, float]]:
        if chapter not in self.chapters:
            return []
        qw, qc = self.wv.transform([text]), self.cv.transform([text])
        s = (W_WORD * (self.Xw @ qw.T).toarray().ravel() + W_CHAR * (self.Xc @ qc.T).toarray().ravel()
             + W_CTX * (self.Xx @ qw.T).toarray().ravel())
        s = np.where(self.chapter == chapter, s, s * CROSS)
        order = np.argsort(-s, kind="stable")[:k]
        return [(self.lines[o]["id"], float(s[o])) for o in order]


def build(lines, chunks, questions, chapter_of, answers, disputed, reviews):
    m = Matcher(lines, chunks)
    links, cands = [], []
    for qid in sorted(questions):
        ch = chapter_of.get(qid)
        if not ch:
            continue
        key = None if qid in disputed else answers.get(qid)
        top = m.candidates(question_text(questions[qid], key if key not in (None, "-", "BONUS") else None), ch)
        if not top:
            continue
        margin = top[0][1] - (top[1][1] if len(top) > 1 else 0.0)
        cands.append({"question_id": qid, "chapter_id": ch, "candidates": [[i, round(s, 4)] for i, s in top], "margin": round(margin, 4)})
        r = reviews.get(qid)
        if r is not None:
            if r.get("line_id"):
                links.append({"question_id": qid, "line_id": r["line_id"], "score": None, "margin": None, "source": r.get("by", "review")})
            continue
        if top[0][1] >= MIN_SCORE:
            links.append({"question_id": qid, "line_id": top[0][0], "score": round(top[0][1], 4), "margin": round(margin, 4), "source": "auto"})
    return links, cands


def inputs():
    raw = load_jsonl(P / "ncert_chunks.jsonl")
    lines = build_lines(raw)  # same ids as ncert_lines.jsonl (built from the same chunks)
    chunks = {c["id"]: c["content"] for c in raw}
    questions = {}
    for name in ("biology_2007_2025.jsonl", "biology_2026_questions.jsonl"):
        for q in load_jsonl(P / name):
            questions[q["id"]] = q
    chapter_of = {r["id"]: r["chapter_id"] for r in load_jsonl(P / "question_sections.jsonl") if r.get("chapter_id")}
    answers = json.loads((P / "keys" / "db_answers_snapshot.json").read_text(encoding="utf-8"))
    rp = P / "line_link_reviews.json"
    reviews = json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else {}
    return lines, chunks, questions, chapter_of, answers, disputed_ids(), reviews


def main() -> int:
    links, cands = build(*inputs())
    for name, rows in (("question_lines.jsonl", links), ("line_link_candidates.jsonl", cands)):
        with (P / name).open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    src = defaultdict(int)
    for l in links:
        src[l["source"]] += 1
    print(json.dumps({"questions_with_candidates": len(cands), "links": len(links), **src}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
