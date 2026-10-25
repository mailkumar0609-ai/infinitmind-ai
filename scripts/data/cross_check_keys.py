"""Cross-check our stored answer keys against a second, independent published source (the MTG 1988–2020 chapterwise
book), question by question.

This is NOT official verification (rule 5 wants NTA/CBSE keys; see official_keys.py). It finds keys that two
published sources disagree on, which are the ones most likely to be wrong and should be checked first.

Options in the book can be in a different order from the exam booklet, so the book's key is mapped through the
option TEXT: book key letter -> book option text -> our option with the same text -> our label.

Usage:
  python scripts/data/cross_check_keys.py \
      --answers data/processed/keys/db_answers_snapshot.json \
      --out data/processed/keys/mtg_crosscheck.csv
"""
from __future__ import annotations

import argparse
import csv
import difflib
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from private_files import mtg_book  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PROCESSED = ROOT / "data" / "processed"
OUR_FILES = ["biology_2007_2025.jsonl", "biology_2026_questions.jsonl"]
LABELS = ("A", "B", "C", "D")
MIN_SIMILARITY = 0.85  # option texts must be this similar to count as "the same option"


def norm(s: str | None) -> str:
    s = (s or "").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def similarity(a: str, b: str) -> float:
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    return difflib.SequenceMatcher(None, a, b).ratio()


def map_label(book_options: dict, book_key: str, our_options: dict) -> str | None:
    """Our label for the option the book marks correct, or None if the texts don't line up unambiguously."""
    text = book_options.get(book_key)
    if not text:
        return None
    scores = sorted(((similarity(text, our_options.get(lab, "")), lab) for lab in LABELS), reverse=True)
    best, second = scores[0], scores[1]
    if best[0] < MIN_SIMILARITY or best[0] - second[0] < 0.05:
        return None
    return best[1]


def classify(our_key: str | None, mapped: str | None) -> str:
    if our_key in (None, "-"):
        return "no-key"
    if our_key == "BONUS":
        return "bonus"
    if mapped is None:
        return "unaligned"
    return "agree" if mapped == our_key else "disagree"


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.open(encoding="utf-8") if line.strip()]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--answers", type=Path, required=True, help="JSON {question_id: answer} snapshot of the DB")
    ap.add_argument("--book", type=Path, default=None, help="MTG book extract (default: MTG_BOOK_FILE or data/private/)")
    ap.add_argument("--matches", type=Path, default=PROCESSED / "book_mtg_matches.json")
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args(argv)

    answers: dict[str, str] = json.loads(args.answers.read_text(encoding="utf-8"))
    book = {(r["chapter_no"], r["q_no"]): r for r in load_jsonl(args.book or mtg_book())}
    ours: dict[str, dict] = {}
    for name in OUR_FILES:
        p = PROCESSED / name
        if p.exists():
            for r in load_jsonl(p):
                ours[r["id"]] = r
    matches = json.loads(args.matches.read_text(encoding="utf-8"))

    rows, counts = [], Counter()
    for chapter_no, book_q, qid in matches:
        if qid not in answers:  # not an approved Biology question in the DB
            continue
        b = book.get((chapter_no, book_q))
        q = ours.get(qid)
        if not b or not q or not b.get("key"):
            counts["no-book-key"] += 1
            continue
        mapped = map_label(b["options"], b["key"], q.get("options_en") or {})
        status = classify(answers[qid], mapped)
        counts[status] += 1
        rows.append(
            {
                "question_id": qid,
                "status": status,
                "our_key": answers[qid],
                "book_key_mapped": mapped or "",
                "book_ref": f"MTG ch{chapter_no} q{book_q} key {b['key']}",
                "stem": (q.get("stem_en") or "")[:300],
                **{f"opt_{lab}": (q.get("options_en") or {}).get(lab, "")[:160] for lab in LABELS},
            }
        )

    order = {"disagree": 0, "unaligned": 1, "no-key": 2, "bonus": 3, "agree": 4}
    rows.sort(key=lambda r: (order[r["status"]], r["question_id"]))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ["question_id"])
        w.writeheader()
        w.writerows(rows)
    print(json.dumps(dict(counts), sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
