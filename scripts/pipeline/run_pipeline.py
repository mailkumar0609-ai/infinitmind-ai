"""Data pipeline: ONE command that rebuilds every derived data file, checks it, and decides which forecast models go
live. Run by GitHub Actions (.github/workflows/pipeline.yml) every week and whenever data or scripts change, so no
step depends on someone remembering to run it.

Stages (in order; any failure stops the run and nothing is published):
  1. tests        every scripts/**/test_*.py
  2. links        scripts/data/line_links.py   question -> NCERT line (reviewed links applied)
  3. lines        scripts/data/ncert_lines.py  tiers + checked cards
                  scripts/data/exemplar_bank.py  checked NCERT Exemplar MCQs -> lines (practice only; never used
                  by the forecasts below, which read past papers only)
  4. line model   champion / challenger: the mix weights tuned on the validation years (challenger) against the
                  weights now live (champion, data/processed/models/registry.json), both scored on the test years
                  (never used for tuning). The better one is used; ties keep the champion. Must beat section ranking.
  5. sections     scripts/forecast/section_forecast.py (study plan)
  6. concepts     scripts/forecast/s7_models.py (picks its own winner on validation years)
  7. gates        row counts and accuracy must not collapse against the last good run (catches broken data).
Writes data/processed/pipeline_report.json (ok, models to activate, metrics, gate results) and, when ok, the registry.
The loaders (scripts/db/load_ncert.mjs, scripts/db/load_forecasts.mjs) refuse to publish a report that is not ok.

Years are taken from the data: add the NEET 2027 paper (questions + official key + tags) and every window moves on.

usage: python3 scripts/pipeline/run_pipeline.py [--skip-tests]
"""
from __future__ import annotations

import datetime as dt
import glob
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"
BT = P / "backtest"
REPORT = P / "pipeline_report.json"
REGISTRY = P / "models" / "registry.json"
for d in ("data", "forecast"):
    sys.path.insert(0, str(ROOT / "scripts" / d))

Q_FILES = ["biology_2007_2025.jsonl", "biology_2026_questions.jsonl"]
TAG_FILES = ["biology_tags.jsonl", "biology_tags_2026.jsonl", "biology_tags_book_1988_2006.jsonl", "biology_tags_book_extra_papers.jsonl"]

# How far a metric may fall against the last good run before the pipeline refuses to publish.
TOL = {"coverage": 0.05, "brier": 0.01, "recall": 0.06}
MIN_SHARE = {"links": 0.9, "lines": 0.95, "cards": 0.8, "exemplar": 0.9}


def read_json(path: Path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def line_version(mix) -> str:
    return "line-mix-v1" if tuple(mix) == (1, 0.25, 2) else "line-mix-" + "-".join(str(x) for x in mix)


def run_tests() -> dict:
    failed = []
    files = sorted(glob.glob(str(ROOT / "scripts" / "*" / "test_*.py")))
    for f in files:
        r = subprocess.run([sys.executable, f], cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0:
            failed.append({"file": os.path.relpath(f, ROOT), "error": (r.stderr or r.stdout)[-400:]})
    return {"files": len(files), "failed": failed}


def line_stage(registry: dict) -> dict:
    import line_forecast as lf
    import line_repeat_test as lrt

    lines, links = lrt.load()
    val, test = lrt.split_years(links)
    dens = {y: lrt.densities(lines, links, y) for y in val + test}
    targets = {y: [k["line"] for k in links if k["year"] == y] for y in val + test}

    def score(mix):
        s = lrt.model_scores
        vals = [lrt.coverage(lines, s(dens[y], *mix), targets[y], b) for y in test for b in (0.10, 0.25)]
        return sum(vals) / len(vals)

    challenger = tuple(lrt.tune_mix(lines, dens, targets, val))
    champion = tuple(registry.get("line", {}).get("mix") or challenger)
    s_ch, s_champ, s_section = score(challenger), score(champion), score((0, 0, 1))
    mix = challenger if s_ch > s_champ + 1e-9 else champion
    target = test[-1] + 1
    rows = lf.reading_order(lines, links, target, mix)
    with open(P / "line_forecast.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    return {
        "version": line_version(mix), "target_year": target, "mix": list(mix), "rows": len(rows),
        "file": "data/processed/line_forecast.jsonl", "val_years": val, "test_years": test,
        "metrics": {"coverage": round(max(s_ch, s_champ) if mix == challenger else s_champ, 4), "section_baseline": round(s_section, 4),
                    "challenger": round(s_ch, 4), "champion": round(s_champ, 4)},
        "promoted": mix != champion,
    }


def section_stage() -> dict:
    import section_forecast as sf

    bt, plan = sf.run(str(P / "ncert_sections.jsonl"), str(P / "question_sections.jsonl"), str(BT))
    at25 = [r["model"] for r in bt if r["budget"] == 0.25]
    target = plan[0]["target_year"]
    return {"version": sf.MODEL_VERSION, "target_year": target, "rows": len(plan), "file": f"data/processed/backtest/study_plan_{target}.csv",
            "metrics": {"coverage": round(sum(at25) / len(at25), 4)}}


def concept_stage() -> dict:
    import s7_models as s7

    res = s7.run(",".join(str(P / f) for f in Q_FILES), ",".join(str(P / f) for f in TAG_FILES), str(BT))
    w = res["winner"]
    target = res["forecast"][0]["target_year"]
    return {"version": s7.MODEL_VERSION.format(w), "target_year": target, "rows": len(res["forecast"]), "winner": w,
            "file": f"data/processed/backtest/forecast_{target}_{w}.csv",
            "metrics": {"brier": round(res["test"][(w, "co_brier_cal")], 4), "recall": round(res["test"][(w, "ch_recall@10")], 4)}}


def gates(report: dict, last: dict | None) -> list[dict]:
    out = []

    def gate(name, ok, detail):
        out.append({"name": name, "ok": bool(ok), "detail": detail})

    m = report["models"]
    gate("line ranking beats section ranking", m["line"]["metrics"]["coverage"] > m["line"]["metrics"]["section_baseline"],
         f'{m["line"]["metrics"]["coverage"]} vs {m["line"]["metrics"]["section_baseline"]}')
    gate("one reading-order row per NCERT line", m["line"]["rows"] == report["counts"]["lines"], f'{m["line"]["rows"]} / {report["counts"]["lines"]}')
    gate("forecasts are for the next exam", len({m[k]["target_year"] for k in m}) == 1, str({k: m[k]["target_year"] for k in m}))
    if last and last.get("ok"):
        for k, share in MIN_SHARE.items():
            prev = last["counts"].get(k, 0)
            now = report["counts"].get(k, 0)
            gate(f"{k} did not collapse", now >= share * prev, f"{now} vs last {prev}")
        for kind in ("line", "section"):
            prev = last["models"][kind]["metrics"]["coverage"]
            gate(f"{kind} accuracy held", m[kind]["metrics"]["coverage"] >= prev - TOL["coverage"], f'{m[kind]["metrics"]["coverage"]} vs last {prev}')
        prev = last["models"]["concept"]["metrics"]
        gate("concept calibration held", m["concept"]["metrics"]["brier"] <= prev["brier"] + TOL["brier"], f'{m["concept"]["metrics"]["brier"]} vs last {prev["brier"]}')
        gate("chapter recall held", m["concept"]["metrics"]["recall"] >= prev["recall"] - TOL["recall"], f'{m["concept"]["metrics"]["recall"]} vs last {prev["recall"]}')
    return out


def main(argv) -> int:
    last = read_json(REPORT, None)
    registry = read_json(REGISTRY, {})
    report = {"generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "ok": False, "stages": {}}
    try:
        if "--skip-tests" not in argv:
            t = run_tests()
            report["stages"]["tests"] = t
            if t["failed"]:
                raise RuntimeError(f'{len(t["failed"])} test file(s) failed: ' + ", ".join(f["file"] for f in t["failed"]))
        import exemplar_bank
        import line_links
        import ncert_lines

        line_links.main()
        ncert_lines.main()
        exemplar_bank.main()
        counts = {
            "links": sum(1 for _ in open(P / "question_lines.jsonl")),
            "lines": sum(1 for _ in open(P / "ncert_lines.jsonl")),
            "cards": sum(1 for _ in open(P / "line_cards.jsonl")),
            "exemplar": sum(1 for _ in open(P / "exemplar_bank.jsonl")),
        }
        report["counts"] = counts
        report["models"] = {"line": line_stage(registry), "section": section_stage(), "concept": concept_stage()}
        report["gates"] = gates(report, last)
        bad = [g for g in report["gates"] if not g["ok"]]
        if bad:
            raise RuntimeError("gate failed: " + "; ".join(f'{g["name"]} ({g["detail"]})' for g in bad))
        report["ok"] = True
    except Exception as e:  # noqa: BLE001 — every failure must end up in the report
        report["error"] = str(e)[:1000]
    REPORT.write_text(json.dumps(report, indent=1, default=str), encoding="utf-8")
    if report["ok"]:
        REGISTRY.parent.mkdir(parents=True, exist_ok=True)
        REGISTRY.write_text(json.dumps({k: {kk: v for kk, v in m.items() if kk in ("version", "target_year", "mix", "metrics")}
                                        for k, m in report["models"].items()}, indent=1), encoding="utf-8")
    print(json.dumps({"ok": report["ok"], "error": report.get("error"),
                      "models": {k: (v["version"], v["target_year"], v["metrics"]) for k, v in report.get("models", {}).items()}}, default=str))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
