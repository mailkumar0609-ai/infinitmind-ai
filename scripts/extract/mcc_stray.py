"""MCC NEET UG 2026 stray vacancy round: every row of the official "Stray Round" allotment PDF is a new allotment.
The layout is the same as Round 1 (one table, no earlier rounds beside it), so this reuses mcc_closing.parse.
Output: data/processed/mcc_round4_new_2026.json (merged by merge_mcc_rounds.py).
Usage: python3 scripts/extract/mcc_stray.py path/to/stray_vacancy.pdf
"""
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mcc_closing import parse  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "data" / "processed" / "mcc_round4_new_2026.json"


def main() -> None:
    text = subprocess.run(["pdftotext", "-layout", sys.argv[1], "-"], check=True, capture_output=True, text=True).stdout
    rows = parse(text)
    serials = [int(re.match(r"^\s*(\d+)", l).group(1)) for l in text.splitlines() if re.match(r"^\s*\d+\s+\d+\s", l) and re.search(r"\s(MBBS|BDS|B\.Sc\. Nursing)\s", l)]
    problems = []
    if len(rows) != max(serials):
        problems.append(f"{len(rows)} rows read but the serial numbers go to {max(serials)}")
    if any(not r["category"] for r in rows):
        problems.append(f"{sum(1 for r in rows if not r['category'])} rows without a category")
    if any(not r["institute"] for r in rows):
        problems.append("rows without an institute")
    if problems:
        sys.exit("; ".join(problems))
    OUT.write_text(json.dumps({"source": "MCC NEET UG 2026 stray vacancy round allotment (mcc.nic.in)", "round": 4, "label": "stray", "rows": rows}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"{len(rows)} allotments -> {OUT}")


if __name__ == "__main__":
    main()
