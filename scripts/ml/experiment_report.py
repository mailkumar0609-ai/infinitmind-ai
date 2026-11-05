"""Rule experiments: decide a winner only on clear evidence, then the app uses it for everyone.

Each student is placed in one arm of each experiment by a hash of (experiment, student id) (src/lib/experiments.ts);
the Goal Agent logs the arm in agent_events (agent 'goal', action 'plan', detail.arms). The outcome is the change in
predicted score per hour of practice over the student's time in the arm (from goal 'week_snapshot' events and
attempts). A winner needs MIN_PER_ARM students in every arm and a 95% interval for (best - second) above zero.
Until then nothing changes. Never touches marks or keys.

usage: python3 scripts/ml/experiment_report.py [--dry-run]
"""
from __future__ import annotations

import json
import math
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(__file__))
from irt_fit import _req  # noqa: E402

MIN_PER_ARM = 100


def decide(outcomes: dict[str, list[float]]) -> tuple[str | None, dict]:
    """outcomes: arm -> list of per-student gains. Returns (winner or None, summary)."""
    summary = {}
    for arm, xs in outcomes.items():
        n = len(xs)
        mean = sum(xs) / n if n else 0.0
        var = sum((x - mean) ** 2 for x in xs) / (n - 1) if n > 1 else 0.0
        summary[arm] = {"n": n, "mean": round(mean, 4), "se": round(math.sqrt(var / n), 4) if n else None}
    if len(summary) < 2 or any(v["n"] < MIN_PER_ARM for v in summary.values()):
        return None, summary
    ranked = sorted(summary.items(), key=lambda kv: kv[1]["mean"], reverse=True)
    (best, a), (_, b) = ranked[0], ranked[1]
    diff = a["mean"] - b["mean"]
    se = math.sqrt(a["se"] ** 2 + b["se"] ** 2)
    summary["_diff"] = {"best": best, "diff": round(diff, 4), "low95": round(diff - 1.96 * se, 4)}
    return (best if diff - 1.96 * se > 0 else None), summary


def main() -> None:
    if not os.environ.get("NEXT_PUBLIC_SUPABASE_URL"):
        print("skip: no database credentials")
        return
    plans = _req("GET", "agent_events?select=student_id,detail,created_at&agent=eq.goal&action=eq.plan&order=created_at") or []
    snaps = _req("GET", "agent_events?select=student_id,detail,created_at&agent=eq.goal&action=eq.week_snapshot&order=created_at") or []
    arms: dict[str, dict[str, str]] = defaultdict(dict)  # student -> experiment -> arm (first seen)
    for p in plans:
        # Arms change behaviour only for students behind their goal, so only they are compared.
        if (p.get("detail") or {}).get("status") not in ("behind", "stretch"):
            continue
        for exp, arm in ((p.get("detail") or {}).get("arms") or {}).items():
            arms[p["student_id"]].setdefault(exp, arm)
    proj: dict[str, list[float]] = defaultdict(list)
    for s in snaps:
        v = (s.get("detail") or {}).get("projected")
        if v is not None:
            proj[s["student_id"]].append(float(v))
    weeks_gain = {sid: (v[-1] - v[0]) / max(1, len(v) - 1) for sid, v in proj.items() if len(v) >= 2}
    experiments: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    for sid, by_exp in arms.items():
        if sid in weeks_gain:
            for exp, arm in by_exp.items():
                experiments[exp][arm].append(weeks_gain[sid])
    for exp, outcomes in experiments.items():
        winner, summary = decide(outcomes)
        print(json.dumps({"experiment": exp, "winner": winner, "summary": summary}))
        if winner and "--dry-run" not in sys.argv:
            _req("POST", "experiment_state?on_conflict=name", [{"name": exp, "winner": winner, "decided_at": "now()", "summary": summary}], {"Prefer": "resolution=merge-duplicates"})
    if not experiments:
        print("no experiment has outcomes yet")


if __name__ == "__main__":
    main()
