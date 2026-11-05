"""One-page hold-out result of the live forecast model for Physics, Chemistry and Biology.

No model calls, no new fitting: it only READS the leakage-safe backtest outputs that `npm run pipeline` already
writes (every test year was predicted from earlier papers only; 2026 was never used for tuning or training):
  data/processed/backtest/{s7_summary,section_backtest}.csv                 (Biology)
  data/processed/backtest/{physics,chemistry}/{s7_summary,section_backtest}.csv

usage: python3 scripts/forecast/holdout_summary.py [--md docs/PREDICTION_RESULTS.md]
Wording follows CLAUDE.md rule 9: "high-probability topics", never "questions that will come".
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
BT = ROOT / "data" / "processed" / "backtest"
SUBJECTS = {"Biology": BT, "Physics": BT / "physics", "Chemistry": BT / "chemistry"}
TEST_YEARS = [2021, 2022, 2023, 2024, 2025]
HOLDOUT = 2026


def _metric(summary: pd.DataFrame, name: str, col: str) -> float | None:
    row = summary[(summary["model"] == "recency") & (summary["metric"] == name)]
    return float(row.iloc[0][col]) if len(row) and col in row.columns and pd.notna(row.iloc[0][col]) else None


def coverage(section: pd.DataFrame, years: list[int], budget: float) -> dict[str, float] | None:
    s = section[(section["year"].isin(years)) & (section["budget"].round(2) == budget)]
    if s.empty:
        return None
    return {"model": s["model"].mean(), "random": s["random"].mean(), "hindsight": s["hindsight"].mean(), "years": len(s)}


def summarise() -> dict[str, dict]:
    out: dict[str, dict] = {}
    for name, d in SUBJECTS.items():
        sm_path, sec_path = d / "s7_summary.csv", d / "section_backtest.csv"
        if not sm_path.exists() or not sec_path.exists():
            continue
        sm, sec = pd.read_csv(sm_path), pd.read_csv(sec_path)
        # Biology's s7_summary has a different column layout in older runs: fall back to the test-years column
        test_col = "test_2021_2025" if "test_2021_2025" in sm.columns else sm.columns[-1]
        hold_col = "holdout_2026" if "holdout_2026" in sm.columns else None
        out[name] = {
            "ch10_test": _metric(sm, "ch_recall@10", test_col),
            "ch10_hold": _metric(sm, "ch_recall@10", hold_col) if hold_col else None,
            "ch15_test": _metric(sm, "ch_recall@15", test_col),
            "ch15_hold": _metric(sm, "ch_recall@15", hold_col) if hold_col else None,
            "co40_test": _metric(sm, "co_recall@40", test_col),
            "co40_hold": _metric(sm, "co_recall@40", hold_col) if hold_col else None,
            "read25_test": coverage(sec, TEST_YEARS, 0.25),
            "read25_hold": coverage(sec, [HOLDOUT], 0.25),
            "read50_test": coverage(sec, TEST_YEARS, 0.5),
            "read50_hold": coverage(sec, [HOLDOUT], 0.5),
        }
    return out


def pct(x: float | None) -> str:
    return "n/a" if x is None else f"{round(100 * x)}%"


def render(res: dict[str, dict]) -> str:
    lines = [
        "# Hold-out test of the topic forecast",
        "",
        "Every year was predicted using **only earlier papers**. 2021–2025 are the test years; **2026 was never used for "
        "tuning or training** (hold-out). The forecast lists *high-probability topics*, not questions that will come.",
        "",
        "## Reading the forecast's top 25% / 50% of NCERT (share of that year's paper inside what you read)",
        "",
        "| Subject | Read | Our ranking, 2021–25 | Random, 2021–25 | Our ranking, 2026 hold-out | Random, 2026 |",
        "|---|---|---|---|---|---|",
    ]
    for name, r in res.items():
        for key, label in (("read25", "top 25%"), ("read50", "top 50%")):
            t, h = r[f"{key}_test"], r[f"{key}_hold"]
            lines.append(f"| {name} | {label} | {pct(t and t['model'])} | {pct(t and t['random'])} | {pct(h and h['model'])} | {pct(h and h['random'])} |")
    lines += [
        "",
        "## Chapters and concepts (share of the year's questions inside the forecast's top list)",
        "",
        "| Subject | Top 10 chapters, 2021–25 | Top 10 chapters, 2026 | Top 15 chapters, 2026 | Top 40 concepts, 2021–25 | Top 40 concepts, 2026 |",
        "|---|---|---|---|---|---|",
    ]
    for name, r in res.items():
        lines.append(f"| {name} | {pct(r['ch10_test'])} | {pct(r['ch10_hold'])} | {pct(r['ch15_hold'])} | {pct(r['co40_test'])} | {pct(r['co40_hold'])} |")
    lines += [
        "",
        "## How to say it (and what not to say)",
        "- Say: \"Reading the top 25% of NCERT by our ranking covered X% of the 2026 paper; random reading covers Y%.\"",
        "- Do not say the app predicts questions, or give one number across subjects: Physics and Chemistry were hard to link to NCERT lines.",
        "- Weak spots to admit: concept-level accuracy is below chapter-level, and the 2026 hold-out is one year only.",
        "",
        "_Generated by `scripts/forecast/holdout_summary.py` from the saved backtest files; no model calls._",
    ]
    return "\n".join(lines) + "\n"


def main() -> None:
    res = summarise()
    if not res:
        sys.exit("no backtest files found: run `npm run pipeline` first")
    text = render(res)
    if "--json" in sys.argv:
        import json
        rows = []
        for name, r in res.items():
            for key, label in (("read25", 25), ("read50", 50)):
                t, h = r[f"{key}_test"], r[f"{key}_hold"]
                rows.append({"subject": name, "readPct": label,
                             "oursTest": t and round(100 * t["model"]), "randomTest": t and round(100 * t["random"]),
                             "oursHoldout": h and round(100 * h["model"]), "randomHoldout": h and round(100 * h["random"])})
        out = {"testYears": TEST_YEARS, "holdoutYear": HOLDOUT, "rows": rows}
        Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(out, indent=1), encoding="utf-8")
    if "--md" in sys.argv:
        Path(sys.argv[sys.argv.index("--md") + 1]).write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
