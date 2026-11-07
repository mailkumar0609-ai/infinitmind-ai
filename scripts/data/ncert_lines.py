"""NCERT line map: every NCERT Biology sentence as a trackable "line", its tier, the past questions that test it,
and a fill-the-blank "line card" for the important ones.

Inputs (data/processed/): ncert_chunks.jsonl, question_lines.jsonl (question -> line links from line_links.py,
reviewed), biology_2007_2025.jsonl + biology_2026_questions.jsonl (stems/options, for card vocabulary).
Run line_links.py first; this script only reads its links.

Outputs (data/processed/):
  ncert_lines.jsonl     {id, chunk_id, section_id, chapter_id, seq, text, tier, asked, last_asked}
  line_cards.jsonl      {line_id, prompt, answer}

Tiers (from 1,500+ past questions linked to passages, 2005–2026):
  gold  - the line was tested by 2 or more past questions
  high  - other lines of the passages that gave 80% of past questions (most questions come from these passages)
  core  - other lines of any passage a past question came from
  rest  - everything else
A line is a sentence of at least MIN_WORDS words. "Passages" for the high tier are the passages of the linked lines.

Line cards: the exact NCERT sentence with one key term blanked. The term must be NEET vocabulary — a word that past
NEET/AIPMT questions use (answer options count most) — that also appears elsewhere in the book but not too often
(so it is specific) and is not everyday English (word frequency, MAX_ZIPF); among those, the least common English
word wins. Questions ("…?") and lines with figure labels get no card.
Cards are drafts; a human approves them before students see them (CLAUDE.md rule 4). line_card_reviews.json (a check
by Claude, not a teacher) drops bad cards, swaps weak blanks for key terms and marks the rest check_ok, so the admin can
approve the checked cards in bulk.

usage: python3 scripts/data/ncert_lines.py
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from wordfreq import zipf_frequency

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ncert_chunks import sentences  # noqa: E402
from ai_links import ai_links  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"

MIN_WORDS = 6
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


def add_figure_lines(lines: list[dict], path: Path | None = None) -> list[dict]:
    """NCERT Biology figures (caption + labels read from the diagram, ncert_figures_bio.py) as extra lines, each placed
    right after the first line of its chapter that mentions it ("Figure 9.4" / "Fig. 9.4"); id <chunk>-fig9.4.
    Not used for the reading order: as ranked lines they added 4% more reading for no extra coverage (blind test
    2016-2026, Oct 25 2026). Used to show each paragraph's figures in the paragraph practice mode."""
    path = path or Path(__file__).resolve().parents[2] / "data" / "processed" / "ncert_figures_bio.jsonl"
    if not path.exists():
        return lines
    figs = [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()]
    after: dict[int, list[dict]] = {}
    for f in figs:
        ref = re.compile(rf"\bFig(?:ure|\.)\s*{re.escape(f['figure'])}(?!\d)")
        at = next((i for i, l in enumerate(lines) if l["chapter_id"] == f["chapter_id"] and ref.search(l["text"])), None)
        if at is None:
            continue
        l = lines[at]
        after.setdefault(at, []).append({"id": f"{l['chunk_id']}-fig{f['figure']}", "chunk_id": l["chunk_id"], "section_id": l["section_id"],
                                         "chapter_id": l["chapter_id"], "seq": 900 + len(after.get(at, [])) + int(f['figure'].split('.')[1]),
                                         "text": f["text"], "kind": "figure"})
    out = []
    for i, l in enumerate(lines):
        out.append(l)
        out += after.get(i, [])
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


def build_cards(lines: list[dict], questions: dict, reviews: dict | None = None, hot_chunks: set[str] | None = None) -> list[dict]:
    """Draft cards for gold/high lines and for EVERY line of a hot paragraph (hot_chunks: paragraphs NEET has asked
    before, for the hot-paragraph practice deck). A review (line_card_reviews.json) for the same auto blank decides:
    ok keeps it, fix uses the reviewer's blank, reject drops it. Cards carry check_ok (True / None = not checked)."""
    hot_chunks = hot_chunks or set()
    reviews = reviews or {}
    by = reviews.get("by")
    checked = reviews.get("cards", {})
    df = Counter()
    for l in lines:
        df.update({w.lower() for w in WORD.findall(l["text"])})
    option_vocab, stem_vocab = exam_vocab(questions)
    cards = []
    for l in lines:
        if (l["tier"] not in CARD_TIERS and l["chunk_id"] not in hot_chunks) or not card_worthy(l["text"]):
            continue
        term = pick_term(l["text"], df, option_vocab, stem_vocab)
        if not term:
            continue
        r = checked.get(l["id"])
        if not r or r.get("for_answer") != term:  # not checked, or the auto blank changed since the check
            cards.append({"line_id": l["id"], **make_card(l["text"], term), "check_ok": None, "checked_by": None, "check_note": None})
        elif r["verdict"] == "ok":
            cards.append({"line_id": l["id"], **make_card(l["text"], term), "check_ok": True, "checked_by": by, "check_note": None})
        elif r["verdict"] == "fix":
            cards.append({"line_id": l["id"], **make_card(l["text"], r["answer"]), "check_ok": True, "checked_by": by, "check_note": r.get("note")})
    return cards


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()]


def main() -> int:
    chunks = load_jsonl(P / "ncert_chunks.jsonl")
    lines = build_lines(chunks)
    questions = {}
    for name in ("biology_2007_2025.jsonl", "biology_2026_questions.jsonl"):
        for q in load_jsonl(P / name):
            questions[q["id"]] = q
    known = {l["id"]: l for l in lines}
    qlines = [q for q in load_jsonl(P / "question_lines.jsonl") if q["line_id"] in known]
    # AI-chosen links for questions the word linker left unlinked (ai_links.py), counted for tiers too
    qlines += ai_links(known, already={q["question_id"] for q in qlines})
    links = [{"chunk_id": known[q["line_id"]]["chunk_id"]} for q in qlines]
    assign_tiers(lines, qlines, links, {k: int(v.get("year") or 0) for k, v in questions.items()})
    rp = P / "line_card_reviews.json"
    # hot paragraphs: every paragraph a question has touched (all the lines it tests, line_links_multi.py)
    multi = P / "question_lines_multi.jsonl"
    hot = {known[q["line_id"]]["chunk_id"] for q in (load_jsonl(multi) if multi.exists() else qlines) if q["line_id"] in known}
    cards = build_cards(lines, questions, json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else None, hot)

    for name, rows in (("ncert_lines.jsonl", lines), ("line_cards.jsonl", cards)):
        with (P / name).open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    tiers = Counter(l["tier"] for l in lines)
    print(json.dumps({"lines": len(lines), **tiers, "question_links": len(qlines), "cards": len(cards),
                      "cards_checked_ok": sum(c["check_ok"] is True for c in cards), "cards_unchecked": sum(c["check_ok"] is None for c in cards)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
