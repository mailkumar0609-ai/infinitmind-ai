"""MCC NEET UG counselling: closing ranks per college, course, quota and category, from the official seat allotment
PDF (mcc.nic.in, "Final Allotment Result for Round 1 of UG Counselling 2026").

Closing rank = the highest rank allotted in that round for that college, course, quota and candidate category.
Output: data/processed/mcc_round1_2026.json (read by src/lib/admissions/mccRound1.ts).

Usage:  python3 scripts/extract/mcc_closing.py path/to/allotment.pdf
Needs poppler's pdftotext. Rows that do not parse fail the run instead of being skipped silently.
"""
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "data" / "processed" / "mcc_round1_2026.json"
CATEGORIES = r"(?:General|OBC|SC|ST|EWS|Open|GNYes)(?: PwD)?"
COURSES = r"(MBBS|BDS|B\.Sc\. Nursing)"
ROW = re.compile(r"^\s*\d+\s+(\d+)\s+(.+?)\s+" + COURSES + r"\s+(.*?)\s*$")


def parse(text: str) -> list[dict]:
    rows = []
    bad = []
    for raw in text.splitlines():
        line = raw.replace("\x0c", "")
        if not re.match(r"^\s*\d+\s+\d+\s", line) or not re.search(r"\s(MBBS|BDS|B\.Sc\. Nursing)\s", line):
            continue
        m = ROW.match(line)
        if not m:
            bad.append(line.strip()[:120])
            continue
        rank, quota_inst, course, cats = m.groups()
        cats = re.sub(r"Allotted.*$", "", cats).strip()  # remark column ("Allotted", "Allotted( NRI" …)
        cand = re.search(r"(%s)\s*$" % CATEGORIES, cats)
        parts = re.split(r"\s{2,}", quota_inst.strip())
        quota = parts[0] if len(parts) > 1 else ""
        inst = " ".join(parts[1:]) if len(parts) > 1 else parts[0]
        rows.append({"rank": int(rank), "quota": quota, "institute": inst, "course": course, "category": "General PwD" if cand and cand.group(1) == "GNYes" else (cand.group(1) if cand else "")})  # "GNYes" = General + disability, glued in the PDF
    if bad:
        sys.exit(f"{len(bad)} rows did not parse, e.g. {bad[:3]}")
    return rows


def closing(rows: list[dict]) -> list[dict]:
    agg: dict[tuple, list[int]] = {}
    for r in rows:
        key = (r["institute"], r["course"], r["quota"], r["category"] or "Unknown")
        a = agg.setdefault(key, [0, 0])
        a[0] = max(a[0], r["rank"])
        a[1] += 1
    return [
        {"institute": k[0], "course": k[1], "quota": k[2], "category": k[3], "closingRank": v[0], "allotted": v[1]}
        for k, v in sorted(agg.items())
    ]


def main() -> None:
    pdf = Path(sys.argv[1])
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], check=True, capture_output=True, text=True).stdout
    rows = parse(text)
    out = closing(rows)
    OUT.write_text(
        json.dumps(
            {
                "source": "MCC NEET UG 2026 Round 1 final seat allotment result (mcc.nic.in)",
                "round": 1,
                "candidates": len(rows),
                "categories": dict(Counter(r["category"] for r in rows)),
                "rows": out,
            },
            ensure_ascii=False,
            indent=0,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(rows)} allotted candidates, {len(out)} closing-rank rows -> {OUT}")


if __name__ == "__main__":
    main()
