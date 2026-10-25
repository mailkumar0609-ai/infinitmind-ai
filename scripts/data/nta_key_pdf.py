"""Read an official NTA (or CBSE) NEET final answer key PDF into data/raw/keys/<paper_id>.csv for official_keys.py.

NTA prints the final key as a table of "Q.No. Answer" pairs for one test booklet code, e.g. "1 3  2 4  3 1 ...";
answer = option number 1-4, several numbers when more than one option was accepted ("2,4" / "2 or 4"), or a word
for a dropped question ("Dropped", "Bonus", "All options").

The PDF must be the key for the SAME booklet code as our paper (the code at the end of the paper id: 2024_NEET_main_Q1
-> code Q1); the script refuses a PDF whose printed code differs, and refuses a table that does not cover 1..N
(N = 180 from 2025, 200 for 2021-2024 with Section B, 180 before 2021) exactly once.

usage: python3 scripts/data/nta_key_pdf.py <key.pdf> <paper_id> [--questions 200]
then:  python3 scripts/data/official_keys.py <paper_id> --source "NTA final answer key NEET (UG) <year>, code <code>"
"""
from __future__ import annotations

import argparse
import csv
import re
import subprocess
import sys
from pathlib import Path

RAW = Path(__file__).resolve().parents[2] / "data" / "raw" / "keys"
DROP = r"(?:dropped|bonus|all\s+options|deleted)"
PAIR = re.compile(rf"(?<!\d)(\d{{1,3}})\s+((?:[1-4](?:\s*(?:,|or|/|&)\s*[1-4])*)|{DROP})(?![\d])", re.I)


def default_questions(paper_id: str) -> int:
    year = int(paper_id[:4])
    return 180 if year >= 2025 or year < 2021 else 200


def parse(text: str, n: int) -> dict[int, str]:
    """{q_no: answer} from the key's text; answer '2' / '2,4' / 'DROPPED'. Raises ValueError unless 1..n appear once."""
    # the column titles are not data
    text = re.sub(r"Q\.?\s*No\.?|Answer\s*Key|Answers?|Test Booklet Code\s*:?\s*\S+", " ", text, flags=re.I)
    out: dict[int, str] = {}
    for q, a in PAIR.findall(text):
        q = int(q)
        if not 1 <= q <= n:
            continue
        a = "DROPPED" if re.fullmatch(DROP, a, re.I) else ",".join(sorted(set(re.findall(r"[1-4]", a))))
        if q in out and out[q] != a:
            raise ValueError(f"question {q} appears twice with different answers ({out[q]} / {a})")
        out[q] = a
    missing = [q for q in range(1, n + 1) if q not in out]
    if missing:
        raise ValueError(f"{len(missing)} question numbers missing from the key, e.g. {missing[:10]}")
    return out


def booklet_code(text: str) -> str | None:
    m = re.search(r"Test\s+Booklet\s+Code\s*:?\s*([A-Z0-9]{1,3})\b", text, re.I)
    return m.group(1).upper() if m else None


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("paper_id")
    ap.add_argument("--questions", type=int)
    a = ap.parse_args(argv)
    text = subprocess.run(["pdftotext", "-layout", a.pdf, "-"], capture_output=True, text=True, check=True).stdout
    code = booklet_code(text)
    want = a.paper_id.rsplit("_", 1)[1].upper()
    if code and code != want:
        print(f"refused: the PDF is for booklet code {code}, the paper {a.paper_id} is code {want}", file=sys.stderr)
        return 2
    key = parse(text, a.questions or default_questions(a.paper_id))
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{a.paper_id}.csv"
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["q_no", "answer"])
        for q in sorted(key):
            w.writerow([q, key[q]])
    print(f"{out}: {len(key)} answers, {sum(v == 'DROPPED' for v in key.values())} dropped, "
          f"{sum(',' in v for v in key.values())} with more than one accepted option (booklet code {code or 'not printed'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
