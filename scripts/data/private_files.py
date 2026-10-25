"""Paths to files that are kept out of the repo (copies of commercial books; docs/COMPLIANCE.md).

The MTG chapterwise Biology book extract lives in data/private/ (gitignored), or wherever MTG_BOOK_FILE points.
Scripts that need it call mtg_book() and stop with a clear message when it is not on this machine; the data
derived from it (tags, dates, book_mtg_matches.json, mtg_crosscheck.csv) is committed and needs no rebuild.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MTG_BOOK_DEFAULT = ROOT / "data" / "private" / "book_mtg_1988_2020_questions.jsonl"


def mtg_book_path() -> Path:
    return Path(os.environ.get("MTG_BOOK_FILE") or MTG_BOOK_DEFAULT)


def mtg_book(required: bool = True) -> Path | None:
    """The book file, or (required) exit with a message / (not required) None when it is missing."""
    p = mtg_book_path()
    if p.exists():
        return p
    if not required:
        return None
    sys.exit(f"MTG book extract not found at {p}. It is kept out of the repo; set MTG_BOOK_FILE or put it in "
             "data/private/. Everything derived from it is already committed.")
