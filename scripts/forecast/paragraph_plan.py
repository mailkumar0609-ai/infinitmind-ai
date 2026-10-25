"""Hot paragraphs: every NCERT paragraph NEET has asked before, in reading order, for "complete the paragraph" study.

Why (docs/SETTER_PATTERNS.md, Oct 25 2026): in Biology, which new line of an asked paragraph the setter picks next looks
random, but the paragraph itself repeats. 2022-2026: 40% of questions hit a line asked before and another 40% a NEW
line in a paragraph asked before. So the study unit is the whole paragraph, not single lines.

Paragraph score = recency-weighted questions on the paragraph per word (half-life HALF_LIFE, every year before the
target), counting every line a question tests (question_lines_multi.jsonl for Biology). Only paragraphs asked at least
once are listed. read_pct = share of the subject's NCERT words read once you finish this paragraph (whole paragraphs,
in rank order).

Backtest (no peeking: for test year Y only years < Y): share of Y's linked questions whose (primary) line is in a
listed paragraph, overall and within the first 25% / 50% of NCERT.

Output data/processed/paragraph_plan_<subject>.jsonl
  {chunk_id, chapter_id, rank, score, read_pct, asked, last_asked, figures: [{figure, caption, labels}]}
These are high-probability paragraphs to study first, not a list of questions that will come.

usage: python3 scripts/forecast/paragraph_plan.py [--subject biology|physics|chemistry]
"""
import json
import os
import re
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))
from line_repeat_test import DP, PC, load, split_years  # noqa: E402

HALF_LIFE = 8
MODEL_VERSION = "para-hot-v1"


def subject_data(subject):
    if subject == "biology":
        lines, links = load()
        targets = links
        if os.path.exists(DP("question_lines_multi.jsonl")):
            links = load("ncert_lines.jsonl", "question_lines_multi.jsonl")[1]
        return lines, links, targets
    lines, links = load("ncert_lines_pc.jsonl", "question_lines_pc.jsonl", PC[subject])
    return lines, links, links


def plan(lines, links, year):
    """Asked-before paragraphs for `year`, best first, with their cumulative share of NCERT words."""
    words, chapter = Counter(), {}
    for l in lines:
        words[l["chunk_id"]] += l["words"]
        chapter[l["chunk_id"]] = l["chapter_id"]
    weight, asked, last = Counter(), Counter(), {}
    seen = set()
    for k in links:
        if k["year"] < year:
            weight[k["chunk"]] += 0.5 ** ((year - 1 - k["year"]) / HALF_LIFE)
            asked[k["chunk"]] += 1
            last[k["chunk"]] = max(last.get(k["chunk"], 0), k["year"])
            seen.add(k["chunk"])
    total = sum(words.values())
    order = sorted((c for c in seen if c in words), key=lambda c: (-weight[c] / words[c], c))
    out, used = [], 0
    for rank, c in enumerate(order, start=1):
        used += words[c]
        out.append({"chunk_id": c, "chapter_id": chapter[c], "rank": rank, "score": round(weight[c] / words[c], 6),
                    "read_pct": round(100 * used / total, 2), "asked": asked[c], "last_asked": last[c]})
    return out


def backtest(lines, links, targets, years):
    chunk_of = {l["id"]: l["chunk_id"] for l in lines}
    rows = []
    for y in years:
        pct = {r["chunk_id"]: r["read_pct"] for r in plan(lines, links, y)}
        qs = [chunk_of[k["line"]] for k in targets if k["year"] == y]
        if not qs:
            continue
        rows.append({"year": y, "questions": len(qs), "listed_share_of_ncert": max(pct.values(), default=0),
                     "in_list": sum(c in pct for c in qs) / len(qs),
                     **{f"within_{b}": sum(pct.get(c, 999) <= b for c in qs) / len(qs) for b in (25, 50)}})
    return rows


def figures_by_chunk(lines):
    """Biology figures (ncert_figures_bio.jsonl) attached to the paragraph that first mentions them."""
    path = DP("ncert_figures_bio.jsonl")
    if not os.path.exists(path):
        return {}
    out = {}
    for f in map(json.loads, open(path, encoding="utf-8")):
        ref = re.compile(rf"\bFig(?:ure|\.)\s*{re.escape(f['figure'])}(?!\d)")
        l = next((l for l in lines if l["chapter_id"] == f["chapter_id"] and ref.search(l["text"])), None)
        if l:
            out.setdefault(l["chunk_id"], []).append({"figure": f["figure"], "caption": f["caption"], "labels": f["labels"]})
    return out


def run(subject, target=None, out_file=None):
    lines, links, targets = subject_data(subject)
    _, test = split_years(targets)
    target = target or test[-1] + 1
    rows = plan(lines, links, target)
    figs = figures_by_chunk(lines) if subject == "biology" else {}
    for r in rows:
        r["figures"] = figs.get(r["chunk_id"], [])
    out_file = out_file or DP(f"paragraph_plan_{subject}.jsonl")
    with open(out_file, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    bt = backtest(lines, links, targets, test)
    mean = lambda k: round(sum(r[k] for r in bt) / len(bt), 4) if bt else 0.0  # noqa: E731
    return {"version": f"{MODEL_VERSION}-{subject}", "target_year": target, "rows": len(rows),
            "file": os.path.relpath(out_file, os.path.join(os.path.dirname(__file__), "..", "..")), "test_years": test,
            "metrics": {"in_list": mean("in_list"), "within_25": mean("within_25"), "within_50": mean("within_50"),
                        "listed_share_of_ncert": mean("listed_share_of_ncert")}, "by_year": bt}


if __name__ == "__main__":
    subj = sys.argv[sys.argv.index("--subject") + 1] if "--subject" in sys.argv else "biology"
    res = run(subj)
    print(json.dumps({k: v for k, v in res.items() if k != "by_year"}))
    for r in res["by_year"]:
        print(r)
