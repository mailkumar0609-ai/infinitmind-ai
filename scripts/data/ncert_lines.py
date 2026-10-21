"""NCERT line map: every NCERT Biology sentence as a trackable "line", its tier, the past questions that test it,
and a fill-the-blank "line card" for the important ones.

Inputs (data/processed/): ncert_chunks.jsonl, question_chunks.jsonl (question -> passage links from ncert_chunks.py),
biology_2007_2025.jsonl + biology_2026_questions.jsonl (stems/options), keys/db_answers_snapshot.json,
supabase/data/key_status.sql (disputed keys -> stem only).

Outputs (data/processed/):
  ncert_lines.jsonl     {id, chunk_id, section_id, chapter_id, seq, text, tier, asked, last_asked}
  question_lines.jsonl  {question_id, line_id, score}
  line_cards.jsonl      {line_id, prompt, answer}

Tiers (from 1,500+ past questions linked to passages, 2005–2026):
  gold  - the line was tested by 2 or more past questions
  high  - other lines of the passages that gave 80% of past questions (most questions come from these passages)
  core  - other lines of any passage a past question came from
  rest  - everything else
A line is a sentence of at least MIN_WORDS words. Question -> line: the line of the linked passage most similar
(TF-IDF) to the question text plus its correct option(s) (stem only when the key is disputed).

Line cards: the exact NCERT sentence with one key term blanked. The term must be NEET vocabulary — a word that past
NEET/AIPMT questions use (answer options count most) — that also appears elsewhere in the book but not too often
(so it is specific) and is not everyday English (word frequency, MAX_ZIPF); among those, the least common English
word wins. Questions ("…?") and lines with figure labels get no card.
Cards are drafts; a human approves them before students see them (CLAUDE.md rule 4).

usage: python3 scripts/data/ncert_lines.py
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from wordfreq import zipf_frequency

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ncert_chunks import disputed_ids, sentences  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"

MIN_WORDS = 6
MIN_LINK_SCORE = 0.12  # passage links below this are not trusted (same threshold as the report card)
MIN_LINE_SCORE = 0.10  # question -> line similarity needed to call it "the" line
HIGH_SHARE = 0.80
CARD_TIERS = ("gold", "high")
TERM_MIN_DF, TERM_MAX_DF = 2, 60
MAX_ZIPF = 4.4  # everyday English ("recent", "country", "white") is above this; science terms are below
GENERIC = set(
    """called known found different important process various include includes including which these there their other
    example examples figure figures plants animals organisms another between during present certain several within
    without number numbers large small called also using
    """.split()
)
WORD = re.compile(r"[A-Za-z][A-Za-z\-]{4,}")


def build_lines(chunks: list[dict]) -> list[dict]:
    out = []
    for c in chunks:
        n = 0
        for s in sentences(c["content"]):
            if len(s.split()) < MIN_WORDS:
                continue
            n += 1
            out.append(
                {"id": f"{c['id']}-l{n}", "chunk_id": c["id"], "section_id": c["section_id"], "chapter_id": c["chapter_id"], "seq": n, "text": s}
            )
    return out


def question_text(q: dict, answer: str | None) -> str:
    opts = q.get("options_en") or {}
    labels = [x for x in (answer or "").split(",") if x in opts]
    return (q.get("stem_en") or "") + " " + " ".join(opts[x] for x in labels)


def link_lines(lines: list[dict], links: list[dict], questions: dict, answers: dict, disputed: set) -> list[dict]:
    by_chunk: dict[str, list[int]] = defaultdict(list)
    for i, l in enumerate(lines):
        by_chunk[l["chunk_id"]].append(i)
    vec = TfidfVectorizer(stop_words="english", sublinear_tf=True).fit([l["text"] for l in lines])
    X = vec.transform([l["text"] for l in lines])
    out = []
    for lk in links:
        q = questions.get(lk["question_id"])
        idx = by_chunk.get(lk["chunk_id"], [])
        if not q or not idx:
            continue
        key = None if lk["question_id"] in disputed else answers.get(lk["question_id"])
        sc = (X[idx] @ vec.transform([question_text(q, key if key not in (None, "-", "BONUS") else None)]).T).toarray().ravel()
        best = int(np.argmax(sc))
        if sc[best] >= MIN_LINE_SCORE:
            out.append({"question_id": lk["question_id"], "line_id": lines[idx[best]]["id"], "score": round(float(sc[best]), 4)})
    return out


def assign_tiers(lines: list[dict], qlines: list[dict], links: list[dict], year_of: dict[str, int]) -> None:
    asked = Counter(ql["line_id"] for ql in qlines)
    last: dict[str, int] = {}
    for ql in qlines:
        y = year_of.get(ql["question_id"], 0)
        last[ql["line_id"]] = max(last.get(ql["line_id"], 0), y)
    per_chunk = Counter(lk["chunk_id"] for lk in links)
    total, acc, high_chunks = sum(per_chunk.values()), 0, set()
    for chunk, n in per_chunk.most_common():
        if acc >= HIGH_SHARE * total:
            break
        high_chunks.add(chunk)
        acc += n
    for l in lines:
        n = asked.get(l["id"], 0)
        l["asked"] = n
        l["last_asked"] = last.get(l["id"])
        l["tier"] = "gold" if n >= 2 else "high" if l["chunk_id"] in high_chunks else "core" if l["chunk_id"] in per_chunk else "rest"


def pick_term(text: str, df: Counter, option_vocab: set[str], stem_vocab: set[str]) -> str | None:
    """Best NEET term of the line to blank (see module doc), or None."""
    best, best_key = None, None
    for w in WORD.findall(text):
        lw = w.lower()
        if lw in ENGLISH_STOP_WORDS or lw in GENERIC:
            continue
        in_options, in_stems = lw in option_vocab, lw in stem_vocab
        if not (in_options or in_stems):
            continue
        d = df.get(lw, 0)
        if not (TERM_MIN_DF <= d <= TERM_MAX_DF):
            continue
        zipf = zipf_frequency(lw, "en")
        if zipf > MAX_ZIPF:
            continue
        key = (not in_options, zipf, d, lw)
        if best_key is None or key < best_key:
            best, best_key = w, key
    return best


def make_card(text: str, term: str) -> dict:
    blank = re.sub(rf"\b{re.escape(term)}\b", "_____", text, flags=re.I)
    return {"prompt": blank, "answer": term}


def exam_vocab(questions: dict) -> tuple[set[str], set[str]]:
    options, stems = set(), set()
    for q in questions.values():
        for o in (q.get("options_en") or {}).values():
            options.update(w.lower() for w in WORD.findall(o or ""))
        stems.update(w.lower() for w in WORD.findall(q.get("stem_en") or ""))
    return options, stems


def card_worthy(text: str) -> bool:
    return not text.rstrip().endswith("?") and not re.search(r"\bFig(ure)?\.?\s*\d", text)


def build_cards(lines: list[dict], questions: dict) -> list[dict]:
    df = Counter()
    for l in lines:
        df.update({w.lower() for w in WORD.findall(l["text"])})
    option_vocab, stem_vocab = exam_vocab(questions)
    cards = []
    for l in lines:
        if l["tier"] not in CARD_TIERS or not card_worthy(l["text"]):
            continue
        term = pick_term(l["text"], df, option_vocab, stem_vocab)
        if term:
            cards.append({"line_id": l["id"], **make_card(l["text"], term)})
    return cards


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()]


def main() -> int:
    chunks = load_jsonl(P / "ncert_chunks.jsonl")
    lines = build_lines(chunks)
    links = [l for l in load_jsonl(P / "question_chunks.jsonl") if l["rank"] == 1 and l["score"] >= MIN_LINK_SCORE]
    questions = {}
    for name in ("biology_2007_2025.jsonl", "biology_2026_questions.jsonl"):
        for q in load_jsonl(P / name):
            questions[q["id"]] = q
    answers = json.loads((P / "keys" / "db_answers_snapshot.json").read_text(encoding="utf-8"))
    qlines = link_lines(lines, links, questions, answers, disputed_ids())
    assign_tiers(lines, qlines, links, {k: int(v.get("year") or 0) for k, v in questions.items()})
    cards = build_cards(lines, questions)

    for name, rows in (("ncert_lines.jsonl", lines), ("question_lines.jsonl", qlines), ("line_cards.jsonl", cards)):
        with (P / name).open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    tiers = Counter(l["tier"] for l in lines)
    print(json.dumps({"lines": len(lines), **tiers, "question_links": len(qlines), "cards": len(cards)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
