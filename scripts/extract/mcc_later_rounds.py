"""MCC NEET UG counselling, Rounds 2 and 3: new allotments per college, course, quota and candidate category,
from the official "Final Seat Allotment" PDFs (mcc.nic.in).

These PDFs show the earlier rounds beside the new one, and the pages are rotated, so text order is unreliable.
This reads word positions instead, takes only the LAST round block, and keeps the candidates whose remark says
"Fresh Allotted" or "Upgraded" (candidates who kept the same seat are already counted in the round they got it).
The closing rank over all rounds is then the highest rank in any round (merge_mcc_rounds.py).

Usage:  python3 scripts/extract/mcc_later_rounds.py <round 2|3> path/to/allotment.pdf
Needs pymupdf. Stops with an error if the checks at the end fail.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

import pymupdf

OUT = Path(__file__).resolve().parents[2] / "data" / "processed"
# Column ranges (centre of a word along the rotated page) of the last round block, measured on the official PDFs.
LAYOUT = {
    2: {"rank_min": 795, "cols": [("quota", 420, 480), ("inst", 280, 420), ("course", 205, 280), ("allotted_cat", 145, 205), ("cand_cat", 100, 145), ("option", 65, 100), ("remark", -10, 65)]},
    3: {"rank_min": 1140, "cols": [("quota", 445, 500), ("inst", 290, 445), ("course", 225, 290), ("allotted_cat", 160, 225), ("cand_cat", 105, 160), ("option", 65, 105), ("remark", -10, 65)]},
}
COURSES = {"MBBS", "BDS", "B.Sc. Nursing", "B.Sc Nursing"}
CATS = {"General", "OBC", "SC", "ST", "EWS", "General PwD", "OBC PwD", "SC PwD", "ST PwD", "EWS PwD"}


def clean_cat(c):
    # The PDF glues the PwD flag onto the abbreviation: "GNYes" is a General candidate with a disability.
    return "General PwD" if c == "GNYes" else c


def cell(words):
    words = sorted(words, key=lambda w: (round(w[0] / 4), -w[1]))  # line by line, left to right
    return re.sub(r"\s+", " ", " ".join(w[4] for w in words)).strip()


def page_rows(page, lay):
    words = page.get_text("words")
    footer = [w[0] for w in words if w[4] == "Page"]
    limit = min(footer) - 0.5 if footer else 1e9
    words = [w for w in words if w[0] < limit]
    starts = sorted((w[0], int(w[4])) for w in words if w[4].isdigit() and (w[1] + w[3]) / 2 > lay["rank_min"])
    out = []
    for i, (x, rank) in enumerate(starts):
        nxt = starts[i + 1][0] if i + 1 < len(starts) else limit
        mine = [w for w in words if x - 0.5 <= w[0] < nxt - 0.5]
        row = {"rank": rank}
        for name, lo, hi in lay["cols"]:
            row[name] = cell([w for w in mine if lo <= (w[1] + w[3]) / 2 < hi])
        out.append(row)
    return out


def main() -> None:
    rnd, pdf = int(sys.argv[1]), sys.argv[2]
    lay = LAYOUT[rnd]
    doc = pymupdf.open(pdf)
    rows = []
    for i in range(2, len(doc)):  # pages 1-2 are the abbreviation tables
        rows += page_rows(doc[i], lay)
    ranks = [r["rank"] for r in rows]
    problems = []
    # Ranks are NEET all-India ranks, so there are gaps; they must still rise strictly from the first row to the last.
    if ranks != sorted(ranks) or len(set(ranks)) != len(ranks):
        problems.append("ranks are not strictly increasing: a row was missed or doubled")
    remarks = Counter()
    new = []
    for r in rows:
        rm = r["remark"]
        key = "fresh" if "Fresh" in rm else "upgraded" if "Upgraded" in rm else "retained" if "Retained" in rm else "none" if rm.startswith("Did not") or not rm else "other"
        remarks[key] += 1
        if key in ("fresh", "upgraded"):
            if r["course"] not in COURSES or clean_cat(r["cand_cat"]) not in CATS or not r["inst"] or not r["quota"]:
                problems.append(f"rank {r['rank']}: unreadable {r['course']!r} {r['cand_cat']!r} {r['quota']!r} {r['inst'][:30]!r}")
                continue
            name = r["inst"].split(" , ")[0].strip()
            new.append({"rank": r["rank"], "quota": r["quota"], "institute": name, "course": "B.Sc. Nursing" if r["course"].startswith("B.Sc") else r["course"], "category": clean_cat(r["cand_cat"])})
    print(f"round {rnd}: {len(rows)} rows, remarks {dict(remarks)}, new allotments {len(new)}")
    if problems:
        sys.exit(f"{len(problems)} problems, e.g. {problems[:4]}")
    path = OUT / f"mcc_round{rnd}_new_2026.json"
    path.write_text(json.dumps({"source": f"MCC NEET UG 2026 Round {rnd} final seat allotment (mcc.nic.in)", "round": rnd, "rows": new}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"-> {path}")


if __name__ == "__main__":
    main()
