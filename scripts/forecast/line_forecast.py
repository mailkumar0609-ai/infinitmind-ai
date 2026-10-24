"""NCERT reading order for the next exam: every NCERT Biology line ranked by the "mix" score.

mix = a * line density + b * paragraph density + c * section density, where density = recency-weighted past
questions per word (half-life 8, every year before TARGET_YEAR). The weights a, b, c are chosen on 2017-2021 only
by line_repeat_test.tune_mix; on 2022-2026 (never used for tuning) the mix found 30% of linked questions in the
top 10% of NCERT and 52% in the top 25%, against 20% / 44% for today's section ranking.

This is a list of high-probability lines to read first, not a list of questions that will come.

Output data/processed/line_forecast.jsonl, one row per line in reading order:
  {line_id, rank, score, read_pct, asked, last_asked}
read_pct = share of all NCERT words read once you finish this line (0-100), so "read_pct <= 10" is the top 10%.
asked / last_asked = past questions linked to this line and the latest year.

usage: python3 scripts/forecast/line_forecast.py [--year 2027]
"""
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))
from line_repeat_test import DP, densities, load, model_scores, split_years, tune_mix  # noqa: E402

MODEL_VERSION = "line-mix-v1"


def reading_order(lines, links, year, mix, book=None, score=None):
    """Lines sorted by mix score (ties in book order) with their cumulative share of NCERT words.
    mix = (line, paragraph, section[, book]) weights; book = book_signal densities (needed when the 4th weight > 0).
    score = precomputed {line_id: score} (the setter model, setter_model.py) instead of the mix."""
    if score is None:
        score = model_scores(densities(lines, links, year, book), *mix)
    asked, last = Counter(), {}
    for k in links:
        if k["year"] < year:
            asked[k["line"]] += 1
            last[k["line"]] = max(last.get(k["line"], 0), k["year"])
    total = sum(l["words"] for l in lines)
    used, out = 0, []
    for rank, l in enumerate(sorted(lines, key=lambda l: (-score[l["id"]], l["order"])), start=1):
        used += l["words"]
        out.append({"line_id": l["id"], "rank": rank, "score": round(score[l["id"]], 6),
                    "read_pct": round(100 * used / total, 2), "asked": asked[l["id"]], "last_asked": last.get(l["id"])})
    return out


def main(argv):
    lines, links = load()
    val, test = split_years(links)
    year = int(argv[argv.index("--year") + 1]) if "--year" in argv else test[-1] + 1
    dens = {y: densities(lines, links, y) for y in val}
    targets = {y: [k["line"] for k in links if k["year"] == y] for y in val}
    mix = tune_mix(lines, dens, targets, val)
    rows = reading_order(lines, links, year, mix)
    with open(DP("line_forecast.jsonl"), "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    top10 = [r for r in rows if r["read_pct"] <= 10]
    print(json.dumps({"model_version": MODEL_VERSION, "target_year": year, "mix": mix, "lines": len(rows),
                      "lines_in_top_10pct": len(top10), "asked_before_in_top_10pct": sum(r["asked"] > 0 for r in top10)}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
