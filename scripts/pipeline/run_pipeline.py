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
  7. Physics, Chemistry  scripts/data/tag_pc.py (checked chapter/concept/section tags), ncert_pc_lines.py (passages,
                  lines, links, tiers, cards), then stages 4-6 once per subject on its own lines, sections and tags
                  (model keys physics_line, physics_section, physics_concept, chemistry_…; versions end in -physics /
                  -chemistry). Forecasts use 45 questions per subject, Biology 90.
  8. gates        row counts and accuracy must not collapse against the last good run (catches broken data).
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
PC_Q_FILES = ["physics_2007_2025.jsonl", "chemistry_2007_2025.jsonl", "physics_chemistry_examgoal.jsonl"]
PC_SUBJECTS = {"physics": "phy", "chemistry": "che"}
PC_PAPER = 45  # questions per subject (src/config/neetPattern.ts NEET_UG_PATTERN)

# How far a metric may fall against the last good run before the pipeline refuses to publish.
TOL = {"coverage": 0.05, "brier": 0.01, "recall": 0.06}
MIN_SHARE = {"links": 0.9, "lines": 0.95, "cards": 0.8, "exemplar": 0.9, "physics_lines": 0.95, "chemistry_lines": 0.95,
             "physics_links": 0.9, "chemistry_links": 0.9}


def read_json(path: Path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


PARAGRAPH_MIN_SHARE = 0.6  # hot paragraphs must contain at least 60% of the test years' questions
SETTER_MARGIN = 0.01  # the setter model must beat the mix by 1 point of coverage to replace it


def line_version(mix, subject: str | None = None) -> str:
    """mix = (line, paragraph, section[, book]); a book weight of 0 keeps the old name."""
    mix = tuple(mix)
    if len(mix) == 4 and not mix[3]:
        mix = mix[:3]
    base = "line-mix-v1" if mix == (1, 0.25, 2) else "line-mix-" + "-".join(str(x) for x in mix[:3])
    if len(mix) == 4:
        base += f"-book{mix[3]}"
    return f"{base}-{subject}" if subject else base


def run_tests() -> dict:
    failed = []
    files = sorted(glob.glob(str(ROOT / "scripts" / "*" / "test_*.py")))
    for f in files:
        r = subprocess.run([sys.executable, f], cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0:
            failed.append({"file": os.path.relpath(f, ROOT), "error": (r.stderr or r.stdout)[-400:]})
    return {"files": len(files), "failed": failed}


def line_stage(registry: dict, key: str = "line", subject: str | None = None) -> dict:
    import book_signal
    import line_forecast as lf
    import line_repeat_test as lrt

    if subject:
        lines, links = lrt.load("ncert_lines_pc.jsonl", "question_lines_pc.jsonl", PC_SUBJECTS[subject])
        out = f"line_forecast_{subject}.jsonl"
    else:
        lines, links = lrt.load()
        out = "line_forecast.jsonl"
    val, test = lrt.split_years(links)
    targets = {y: [k["line"] for k in links if k["year"] == y] for y in val + test}  # one (primary) line per question
    if not subject and (P / "question_lines_multi.jsonl").exists():
        # Biology learns from every line a question tests (line_links_multi.py); it is still judged on primary lines
        links = lrt.load("ncert_lines.jsonl", "question_lines_multi.jsonl")[1]
    book = book_signal.for_lines(lines)
    dens = {y: lrt.densities(lines, links, y, book) for y in val + test}

    def score(mix):
        s = lrt.model_scores
        vals = [lrt.coverage(lines, s(dens[y], *mix), targets[y], b) for y in test for b in (0.10, 0.25)]
        return sum(vals) / len(vals)

    pyq_mix = tuple(lrt.tune_mix(lines, dens, targets, val))
    challenger = pyq_mix + (lrt.tune_book(lines, dens, targets, pyq_mix, val),)
    champion = tuple(registry.get(key, {}).get("mix") or challenger)
    champion = champion + (0,) * (4 - len(champion))
    s_ch, s_champ, s_section = score(challenger), score(champion), score((0, 0, 1))
    mix = challenger if s_ch > s_champ + 1e-9 else champion
    s_mix = max(s_ch, s_champ) if mix == challenger else s_champ
    target = test[-1] + 1

    # Challenger 2: the learned setter model (setter_model.py), judged on the same test years (each trained on
    # earlier years only). It replaces the mix only when it is better by SETTER_MARGIN (and the mix takes back a
    # subject only by the same margin), so noise does not flip models every week.
    import setter_model as sm
    setter = sm.SetterModel(lines, links, book)
    vals = []
    for y in test:
        sc = setter.scores(y)
        vals += [lrt.coverage(lines, sc, targets[y], b) for b in (0.10, 0.25)]
    s_setter = sum(vals) / len(vals)
    was_setter = registry.get(key, {}).get("kind") == "setter"
    use_setter = s_setter > s_mix + SETTER_MARGIN if not was_setter else s_setter + SETTER_MARGIN >= s_mix
    score_now = setter.scores(target) if use_setter else None
    rows = lf.reading_order(lines, links, target, mix, book, score_now)
    with open(P / out, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    version = (sm.MODEL_VERSION + (f"-{subject}" if subject else "")) if use_setter else line_version(mix, subject)
    return {
        "version": version, "kind": "setter" if use_setter else "mix", "target_year": target, "mix": list(mix), "rows": len(rows),
        "file": f"data/processed/{out}", "val_years": val, "test_years": test,
        "metrics": {"coverage": round(s_setter if use_setter else s_mix, 4), "section_baseline": round(s_section, 4),
                    "challenger": round(s_ch, 4), "champion": round(s_champ, 4), "setter": round(s_setter, 4)},
        "promoted": version != registry.get(key, {}).get("version"),
    }


def paragraph_stage(subject: str = "biology") -> dict:
    """Hot paragraphs (paragraph_plan.py) for the next exam, with their backtest on the line model's test years."""
    import paragraph_plan as pp

    return pp.run(subject)


def subject_files(subject: str) -> tuple[Path, Path, Path]:
    """One subject's sections and question->section rows from the Physics + Chemistry files, in backtest/<subject>/."""
    d = BT / subject
    d.mkdir(parents=True, exist_ok=True)
    pre = PC_SUBJECTS[subject]
    for src, dst in (("ncert_sections_pc.jsonl", "ncert_sections.jsonl"), ("question_sections_pc.jsonl", "question_sections.jsonl")):
        with open(P / src, encoding="utf-8") as f, open(d / dst, "w", encoding="utf-8") as g:
            for line in f:
                if json.loads(line)["chapter_id"].startswith(pre):
                    g.write(line)
    return d / "ncert_sections.jsonl", d / "question_sections.jsonl", d


def section_stage(subject: str | None = None) -> dict:
    import section_forecast as sf

    if subject:
        secs, qsec, out = subject_files(subject)
        bt, plan = sf.run(str(secs), str(qsec), str(out), PC_PAPER)
    else:
        out = BT
        bt, plan = sf.run(str(P / "ncert_sections.jsonl"), str(P / "question_sections.jsonl"), str(BT))
    at25 = [r["model"] for r in bt if r["budget"] == 0.25]
    target = plan[0]["target_year"]
    return {"version": sf.MODEL_VERSION + (f"-{subject}" if subject else ""), "target_year": target, "rows": len(plan),
            "file": os.path.relpath(out / f"study_plan_{target}.csv", ROOT), "metrics": {"coverage": round(sum(at25) / len(at25), 4)}}


def concept_stage(subject: str | None = None) -> dict:
    import s7_models as s7

    if subject:
        out = BT / subject
        res = s7.run(",".join(str(P / f) for f in PC_Q_FILES), str(P / "pc_tags.jsonl"), str(out), subject)
    else:
        out = BT
        res = s7.run(",".join(str(P / f) for f in Q_FILES), ",".join(str(P / f) for f in TAG_FILES), str(BT))
    w = res["winner"]
    target = res["forecast"][0]["target_year"]
    return {"version": s7.MODEL_VERSION.format(w) + (f"-{subject}" if subject else ""), "target_year": target,
            "rows": len(res["forecast"]), "winner": w, "file": os.path.relpath(out / f"forecast_{target}_{w}.csv", ROOT),
            "metrics": {"brier": round(res["test"][(w, "co_brier_cal")], 4), "recall": round(res["test"][(w, "ch_recall@10")], 4)}}


def gates(report: dict, last: dict | None) -> list[dict]:
    out = []

    def gate(name, ok, detail):
        out.append({"name": name, "ok": bool(ok), "detail": detail})

    m = report["models"]
    for pre, n_lines in [("", report["counts"]["lines"])] + [(f"{s}_", report["counts"][f"{s}_lines"]) for s in PC_SUBJECTS]:
        lm = m[pre + "line"]
        gate(f"{pre}line ranking beats section ranking", lm["metrics"]["coverage"] > lm["metrics"]["section_baseline"],
             f'{lm["metrics"]["coverage"]} vs {lm["metrics"]["section_baseline"]}')
        gate(f"one {pre}reading-order row per NCERT line", lm["rows"] == n_lines, f'{lm["rows"]} / {n_lines}')
        pm = m.get(pre + "paragraph")
        if pm:  # hot paragraphs must still hold most of the test years' questions
            gate(f"{pre}hot paragraphs hold most questions", pm["rows"] > 0 and pm["metrics"]["in_list"] >= PARAGRAPH_MIN_SHARE,
                 f'{pm["metrics"]["in_list"]} of questions in {pm["rows"]} paragraphs')
    gate("forecasts are for the next exam", len({m[k]["target_year"] for k in m}) == 1, str({k: m[k]["target_year"] for k in m}))
    if last and last.get("ok"):
        for k, share in MIN_SHARE.items():
            prev = last["counts"].get(k, 0)
            now = report["counts"].get(k, 0)
            gate(f"{k} did not collapse", now >= share * prev, f"{now} vs last {prev}")
        for pre in [""] + [f"{s}_" for s in PC_SUBJECTS]:
            if pre + "concept" not in last["models"]:  # a subject's first run has nothing to compare with
                continue
            for kind in (pre + "line", pre + "section"):
                prev = last["models"][kind]["metrics"]["coverage"]
                gate(f"{kind} accuracy held", m[kind]["metrics"]["coverage"] >= prev - TOL["coverage"], f'{m[kind]["metrics"]["coverage"]} vs last {prev}')
            prev, now = last["models"][pre + "concept"]["metrics"], m[pre + "concept"]["metrics"]
            gate(f"{pre}concept calibration held", now["brier"] <= prev["brier"] + TOL["brier"], f'{now["brier"]} vs last {prev["brier"]}')
            gate(f"{pre}chapter recall held", now["recall"] >= prev["recall"] - TOL["recall"], f'{now["recall"]} vs last {prev["recall"]}')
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
        import exemplar_sections_pc
        import line_links
        import line_links_multi
        import ncert_lines
        import ncert_pc_lines
        import tag_pc

        line_links.main()
        line_links_multi.main()
        ncert_lines.main()
        tag_pc.main()
        exemplar_sections_pc.main()
        ncert_pc_lines.main()
        exemplar_bank.main()  # after the Physics/Chemistry lines, which its P/C questions link to
        pc_lines = [json.loads(x)["chapter_id"][:3] for x in open(P / "ncert_lines_pc.jsonl")]
        pc_links = [json.loads(x)["line_id"][:3] for x in open(P / "question_lines_pc.jsonl")]
        counts = {
            "links": sum(1 for _ in open(P / "question_lines.jsonl")),
            "lines": sum(1 for _ in open(P / "ncert_lines.jsonl")),
            "cards": sum(1 for _ in open(P / "line_cards.jsonl")),
            "exemplar": sum(1 for _ in open(P / "exemplar_bank.jsonl")),
        }
        for subj, pre in PC_SUBJECTS.items():
            counts[f"{subj}_lines"] = pc_lines.count(pre)
            counts[f"{subj}_links"] = pc_links.count(pre)
        report["counts"] = counts
        report["models"] = {"line": line_stage(registry), "section": section_stage(), "concept": concept_stage(),
                            "paragraph": paragraph_stage("biology")}
        for subj in PC_SUBJECTS:
            report["models"][f"{subj}_line"] = line_stage(registry, f"{subj}_line", subj)
            report["models"][f"{subj}_section"] = section_stage(subj)
            report["models"][f"{subj}_concept"] = concept_stage(subj)
            report["models"][f"{subj}_paragraph"] = paragraph_stage(subj)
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
        REGISTRY.write_text(json.dumps({k: {kk: v for kk, v in m.items() if kk in ("version", "kind", "target_year", "mix", "metrics")}
                                        for k, m in report["models"].items()}, indent=1), encoding="utf-8")
    print(json.dumps({"ok": report["ok"], "error": report.get("error"),
                      "models": {k: (v["version"], v["target_year"], v["metrics"]) for k, v in report.get("models", {}).items()}}, default=str))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
