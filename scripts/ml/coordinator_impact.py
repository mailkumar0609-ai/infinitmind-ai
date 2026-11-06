"""Does the AI coordinator help? The weekly, pre-registered analysis (docs/COORDINATOR_EVIDENCE.md).

Every coordinator event is logged as a trial (agent_events coordinator/trial: event, arm, day, the weak chapters at that
moment). For a mock far below the plan or a missed checkpoint, a random 20% (hash of student, event, day) gets no extra
change: the holdout. Both arms record the same kind of chapters, so they are measured alike.

Measures, fixed before any data (a window is used only once it is complete):
  chapter_accuracy  PRIMARY  accuracy on the event's weak chapters, 14 days after minus 28 days before (points);
                             needs MIN_ANSWERS answers in each window
  next_mock                  the next full mock within 28 days minus the mock that triggered the event (marks / 720)
  missions_done              daily missions completed in the 7 days after (0–7)
Effect = mean(act) − mean(holdout); 90% interval by a bootstrap that resamples students (a student's events stay
together). Verdict: "collecting" until MIN_PER_ARM trials per arm; then "helps" (interval above 0), "hurts" (below 0) or
"no clear difference". If the PRIMARY measure hurts, experiment_state coordinator_<event> = "off": the coordinator stops
that change for everyone. Never touches marks or keys.

usage: python3 scripts/ml/coordinator_impact.py [--out data/processed/coordinator_record.json] [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(__file__))

MIN_PER_ARM = 30
MIN_ANSWERS = 5
PRE_DAYS, POST_DAYS, MOCK_DAYS, MISSION_DAYS = 28, 14, 28, 7
FULL_MOCK = 180
BOOT = 2000
HOLDOUT_EVENTS = ("mock_below_plan", "checkpoint_missed")
MEASURES = ("chapter_accuracy", "next_mock", "missions_done")
PRIMARY = "chapter_accuracy"
IST = timezone(timedelta(hours=5, minutes=30))


def ist_day(ts: str) -> date:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(IST).date()


def chapter_accuracy(answers: list[tuple[date, str, bool]], chapters: set[str], day: date) -> float | None:
    """answers: (day, chapterId, correct). Post (day, day+14] minus pre [day−28, day), in points; None if too few."""
    pre = [c for d, ch, c in answers if ch in chapters and day - timedelta(days=PRE_DAYS) <= d < day]
    post = [c for d, ch, c in answers if ch in chapters and day < d <= day + timedelta(days=POST_DAYS)]
    if len(pre) < MIN_ANSWERS or len(post) < MIN_ANSWERS:
        return None
    return 100 * (sum(post) / len(post) - sum(pre) / len(pre))


def next_mock(mocks: list[tuple[date, float]], day: date, last: float | None) -> float | None:
    if last is None:
        return None
    later = sorted((d, s) for d, s in mocks if day < d <= day + timedelta(days=MOCK_DAYS))
    return later[0][1] - last if later else None


def missions_done(missions: list[tuple[date, str]], day: date) -> float:
    return float(sum(1 for d, st in missions if st == "done" and day < d <= day + timedelta(days=MISSION_DAYS)))


def window_done(day: date, measure: str, today: date) -> bool:
    need = {"chapter_accuracy": POST_DAYS, "next_mock": MOCK_DAYS, "missions_done": MISSION_DAYS}[measure]
    return day + timedelta(days=need) <= today


def effect(rows: list[tuple[str, str, float]], seed: int = 7) -> dict:
    """rows: (student, arm, outcome). Mean per arm, act − holdout, and a 90% student-cluster bootstrap interval."""
    by = {"act": defaultdict(list), "holdout": defaultdict(list)}
    for st, arm, y in rows:
        if arm in by:
            by[arm][st].append(y)
    n = {a: sum(len(v) for v in by[a].values()) for a in by}
    mean = {a: (sum(sum(v) for v in by[a].values()) / n[a] if n[a] else None) for a in by}
    out = {"n_act": n["act"], "n_holdout": n["holdout"], "mean_act": _r(mean["act"]), "mean_holdout": _r(mean["holdout"]), "effect": None, "low90": None, "high90": None}
    if not n["act"] or not n["holdout"]:
        return out
    out["effect"] = _r(mean["act"] - mean["holdout"])
    rng = random.Random(seed)
    groups = {a: list(by[a].values()) for a in by}
    diffs = []
    for _ in range(BOOT):
        m = {}
        for a, g in groups.items():
            pick = [g[rng.randrange(len(g))] for _ in range(len(g))]
            k = sum(len(x) for x in pick)
            m[a] = sum(sum(x) for x in pick) / k
        diffs.append(m["act"] - m["holdout"])
    diffs.sort()
    out["low90"], out["high90"] = _r(diffs[int(0.05 * BOOT)]), _r(diffs[int(0.95 * BOOT) - 1])
    return out


def verdict(e: dict) -> str:
    if e["n_act"] < MIN_PER_ARM or e["n_holdout"] < MIN_PER_ARM or e["low90"] is None:
        return "collecting"
    if e["low90"] > 0:
        return "helps"
    if e["high90"] < 0:
        return "hurts"
    return "no_clear_difference"


def _r(x: float | None) -> float | None:
    return None if x is None else round(x, 2)


def analyse(trials: list[dict], answers: dict, mocks: dict, missions: dict, today: date) -> dict:
    """trials: {student, event, arm, day, chapters, lastMock}. Returns the public record (no student ids in it)."""
    counts = defaultdict(int)
    outcomes: dict[tuple[str, str], list[tuple[str, str, float]]] = defaultdict(list)
    observed: dict[tuple[str, str], list[float]] = defaultdict(list)
    missing: dict[tuple[str, str], int] = defaultdict(int)
    for t in trials:
        counts[t["arm"]] += 1
        day = t["day"]
        for m in MEASURES:
            if not window_done(day, m, today):
                if m == PRIMARY:
                    counts["waiting"] += 1
                continue
            if m == "chapter_accuracy":
                y = chapter_accuracy(answers.get(t["student"], []), set(t["chapters"]), day) if t["chapters"] else None
            elif m == "next_mock":
                y = next_mock(mocks.get(t["student"], []), day, t.get("lastMock"))
            else:
                y = missions_done(missions.get(t["student"], []), day)
            if y is None:
                if m == PRIMARY:
                    missing[(t["event"], t["arm"])] += 1
                continue
            if t["arm"] in ("act", "holdout"):
                outcomes[(t["event"], m)].append((t["student"], t["arm"], y))
            elif t["arm"] == "always":
                observed[(t["event"], m)].append(y)
    rows = []
    for ev in HOLDOUT_EVENTS:
        for m in MEASURES:
            e = effect(outcomes.get((ev, m), []))
            rows.append({"event": ev, "measure": m, "primary": m == PRIMARY, **e, "verdict": verdict(e),
                         "missing_act": missing.get((ev, "act"), 0) if m == PRIMARY else None,
                         "missing_holdout": missing.get((ev, "holdout"), 0) if m == PRIMARY else None})
    obs = [{"event": ev, "measure": m, "n": len(v), "mean": _r(sum(v) / len(v)) if v else None} for (ev, m), v in sorted(observed.items())]
    stop = sorted({r["event"] for r in rows if r["primary"] and r["verdict"] == "hurts"})
    return {
        "updatedAt": today.isoformat(),
        "minPerArm": MIN_PER_ARM,
        "holdoutShare": 0.2,
        "trials": {k: counts.get(k, 0) for k in ("act", "holdout", "always", "off", "waiting")},
        "rows": rows,
        "observational": obs,
        "stopped": stop,
    }


def _load():  # pragma: no cover - network
    from irt_fit import _req

    trials_raw, start = [], 0
    while True:
        page = _req("GET", "agent_events?select=student_id,detail,created_at&agent=eq.coordinator&action=eq.trial&order=created_at", headers={"Range": f"{start}-{start + 999}"}) or []
        trials_raw += page
        if len(page) < 1000:
            break
        start += 1000
    trials = []
    for r in trials_raw:
        d = r["detail"] or {}
        if d.get("arm") not in ("act", "holdout", "always", "off"):
            continue
        last = (d.get("lastMock") or {}).get("score") if isinstance(d.get("lastMock"), dict) else None
        trials.append({"student": r["student_id"], "event": d.get("event"), "arm": d["arm"], "day": date.fromisoformat(d.get("day") or ist_day(r["created_at"]).isoformat()), "chapters": d.get("chapters") or [], "lastMock": last})
    students = sorted({t["student"] for t in trials})
    answers, mocks, missions = defaultdict(list), defaultdict(list), defaultdict(list)
    for i in range(0, len(students), 50):
        ids = ",".join(students[i : i + 50])
        for a in _req("GET", f"attempts?select=student_id,submitted_at,result&student_id=in.({ids})&result=not.is.null") or []:
            qs = (a.get("result") or {}).get("questions", [])
            day = ist_day(a["submitted_at"])
            for q in qs:
                if q.get("outcome") in ("correct", "wrong") and q.get("chapterId"):
                    answers[a["student_id"]].append((day, q["chapterId"], q["outcome"] == "correct"))
            if len(qs) >= FULL_MOCK:
                mocks[a["student_id"]].append((day, float((a["result"].get("total") or {}).get("score", 0))))
        for m in _req("GET", f"daily_missions?select=student_id,mission_date,status&student_id=in.({ids})") or []:
            missions[m["student_id"]].append((date.fromisoformat(m["mission_date"]), m["status"]))
    return trials, answers, mocks, missions


def main() -> None:  # pragma: no cover - network
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/processed/coordinator_record.json")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    if not os.environ.get("NEXT_PUBLIC_SUPABASE_URL"):
        print("skip: no database credentials")
        return
    from irt_fit import _req

    trials, answers, mocks, missions = _load()
    record = analyse(trials, answers, mocks, missions, datetime.now(IST).date())
    if not args.dry_run:
        with open(args.out, "w") as f:
            json.dump(record, f, indent=2)
            f.write("\n")
        for ev in record["stopped"]:
            _req("POST", "experiment_state?on_conflict=name", [{"name": f"coordinator_{ev}", "winner": "off", "decided_at": "now()", "summary": {"reason": "primary measure hurts"}}], {"Prefer": "resolution=merge-duplicates"})
    print(json.dumps(record["trials"]), "stopped:", record["stopped"])


if __name__ == "__main__":
    main()
