"""S12: split NCERT Biology sections into short passages and link every PYQ to the passage(s) it tests.

Inputs (data/processed/): ncert_sections.jsonl (from ncert_sections.py), question_sections.jsonl (question ->
chapter/section), biology_2007_2025.jsonl + biology_2026_questions.jsonl (stems, options),
keys/db_answers_snapshot.json (current keys) and supabase/data/key_status.sql (disputed keys -> stem only).

Outputs (data/processed/):
  ncert_chunks.jsonl     {id, chapter_id, section_id, seq, heading, content, words}
  question_chunks.jsonl  {question_id, chunk_id, rank, score}

Passages: whole sentences, about TARGET words, never across sections. Linking is deterministic TF-IDF
(no LLM, no network): the question text (+ the correct option when its key is usable) against every passage of
the question's chapter, with a small bonus for passages in the section the question was mapped to.
Embeddings (bge-m3, ncert_chunks.embedding) can be added later for semantic search; this does not need them.

usage: python3 scripts/data/ncert_chunks.py [--eval]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from private_files import mtg_book  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"

TARGET, MIN_WORDS, MAX_WORDS = 140, 60, 220
SECTION_BONUS = 0.08   # prefer the section the question was mapped to
SECOND_RATIO = 0.85    # keep a 2nd passage when it scores at least this share of the best
MIN_SCORE = 0.05       # below this the link is noise
MIN_SECTION_WORDS = 30

STOP_PHRASES = re.compile(
    r"choose the correct answer from the options given below|in the light of the above statements|"
    r"choose the most appropriate answer|given below are two statements|which of the following|"
    r"statement i+|assertion \(?a\)?|reason \(?r\)?|match list-?i+ with list-?i+|list-?i+|"
    r"correct|incorrect|true|false|only|options?|answer",
    re.I,
)
SENT_SPLIT = re.compile(r"(?<=[.?!])\s+(?=[A-Z(“\"'])")


def sentences(text: str) -> list[str]:
    return [s.strip() for s in SENT_SPLIT.split(re.sub(r"\s+", " ", text)) if s.strip()]


def chunk_section(text: str) -> list[str]:
    """Group whole sentences into passages of about TARGET words (a single long sentence may exceed MAX)."""
    out, cur, n = [], [], 0
    for s in sentences(text):
        w = len(s.split())
        if cur and (n + w > MAX_WORDS or n >= TARGET):
            out.append(" ".join(cur))
            cur, n = [], 0
        cur.append(s)
        n += w
    if cur:
        if out and n < MIN_WORDS and len(out[-1].split()) + n <= MAX_WORDS + MIN_WORDS:
            out[-1] = out[-1] + " " + " ".join(cur)
        else:
            out.append(" ".join(cur))
    return out


def build_chunks(sections: list[dict]) -> list[dict]:
    chunks = []
    for s in sections:
        heading = f"{s['number']} {s['title']}".strip()
        for i, content in enumerate(chunk_section(s["text"])):
            chunks.append(
                {
                    "id": f"{s['id']}-p{i + 1}",
                    "chapter_id": s["chapter_id"],
                    "section_id": s["id"],
                    "seq": i + 1,
                    "heading": heading,
                    "content": content,
                    "words": len(content.split()),
                }
            )
    return chunks


def question_text(q: dict, answer: str | None) -> str:
    stem = q.get("stem_en") or ""
    opts = q.get("options_en") or {}
    labels = [x for x in (answer or "").split(",") if x in opts]
    text = stem + " " + " ".join(opts[x] for x in labels) if labels else stem + " " + " ".join(opts.values())
    return STOP_PHRASES.sub(" ", text)


def link(
    chunks: list[dict],
    questions: dict[str, dict],
    mapping: dict[str, dict],
    answers: dict[str, str],
    disputed: set[str],
) -> list[dict]:
    vec = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2), min_df=1)
    X = vec.fit_transform([c["heading"] + " " + c["content"] for c in chunks])
    by_chapter: dict[str, list[int]] = defaultdict(list)
    for i, c in enumerate(chunks):
        by_chapter[c["chapter_id"]].append(i)

    links = []
    for qid in sorted(questions):
        m = mapping.get(qid)
        if not m or not m.get("chapter_id") or m["chapter_id"] not in by_chapter:
            continue
        key = None if qid in disputed else answers.get(qid)
        qv = vec.transform([question_text(questions[qid], key if key not in (None, "-", "BONUS") else None)])
        idx = by_chapter[m["chapter_id"]]
        scores = (X[idx] @ qv.T).toarray().ravel()
        scores = scores + np.array([SECTION_BONUS if chunks[i]["section_id"] == m.get("section_id") else 0.0 for i in idx])
        order = np.argsort(-scores, kind="stable")
        best = scores[order[0]]
        if best < MIN_SCORE:
            continue
        links.append({"question_id": qid, "chunk_id": chunks[idx[order[0]]]["id"], "rank": 1, "score": round(float(best), 4)})
        if len(order) > 1 and scores[order[1]] >= SECOND_RATIO * best:
            links.append(
                {"question_id": qid, "chunk_id": chunks[idx[order[1]]]["id"], "rank": 2, "score": round(float(scores[order[1]]), 4)}
            )
    return links


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(l) for l in path.open(encoding="utf-8") if l.strip()]


def disputed_ids() -> set[str]:
    p = ROOT / "supabase" / "data" / "key_status.sql"
    if not p.exists():
        return set()
    return set(re.findall(r"key_status = 'disputed'.*?where id = '([^']+)'", p.read_text(encoding="utf-8")))


def evaluate(links: list[dict], chunks: list[dict], mapping: dict[str, dict]) -> dict:
    """Proxy check against the MTG book's own topic labels (its section titles) for matched questions."""
    book_path, match_path = mtg_book(required=False), P / "book_mtg_matches.json"
    if book_path is None:
        return {}
    book = {(r["chapter_no"], r["q_no"]): r for r in load_jsonl(book_path)}
    title = {c["id"]: c["heading"] for c in chunks}
    sec_title = {c["section_id"]: c["heading"] for c in chunks}
    top = {l["question_id"]: l["chunk_id"] for l in links if l["rank"] == 1}

    def words(s: str) -> set[str]:
        return {w for w in re.findall(r"[a-z]{4,}", s.lower())}

    def agrees(heading: str, topic: str) -> bool:
        a, b = words(heading), words(re.sub(r"^[\d.]+\s*", "", topic))
        return bool(b) and len(a & b) / len(b) >= 0.5

    n = hit_chunk = hit_section = 0
    for chapter_no, q_no, qid in json.loads(match_path.read_text()):
        b = book.get((chapter_no, q_no))
        if not b or not b.get("topic") or qid not in top:
            continue
        n += 1
        hit_chunk += agrees(title[top[qid]], b["topic"])
        hit_section += agrees(sec_title.get(mapping.get(qid, {}).get("section_id"), ""), b["topic"])
    return {"compared": n, "passage_section_agrees": round(hit_chunk / max(n, 1), 3), "mapped_section_agrees": round(hit_section / max(n, 1), 3)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--eval", action="store_true")
    args = ap.parse_args(argv)

    # Same rule as the DB load of ncert_sections: heading-only sections (< 30 words) were not loaded.
    sections = [s for s in load_jsonl(P / "ncert_sections.jsonl") if s["words"] >= MIN_SECTION_WORDS]
    chunks = build_chunks(sections)
    questions = {}
    for name in ("biology_2007_2025.jsonl", "biology_2026_questions.jsonl"):
        for q in load_jsonl(P / name):
            questions[q["id"]] = q
    answers = json.loads((P / "keys" / "db_answers_snapshot.json").read_text(encoding="utf-8"))
    questions = {k: v for k, v in questions.items() if k in answers}  # approved Biology questions in the DB
    mapping = {r["id"]: r for r in load_jsonl(P / "question_sections.jsonl")}
    links = link(chunks, questions, mapping, answers, disputed_ids())

    with (P / "ncert_chunks.jsonl").open("w", encoding="utf-8") as f:
        for c in chunks:
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
    with (P / "question_chunks.jsonl").open("w", encoding="utf-8") as f:
        for l in links:
            f.write(json.dumps(l) + "\n")
    linked = len({l["question_id"] for l in links})
    words = [c["words"] for c in chunks]
    print(json.dumps({
        "sections": len(sections), "passages": len(chunks), "median_words": int(np.median(words)),
        "questions": len(questions), "linked": linked, "links": len(links),
    }))
    if args.eval:
        print(json.dumps(evaluate(links, chunks, mapping)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
