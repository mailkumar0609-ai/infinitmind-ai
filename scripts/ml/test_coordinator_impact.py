"""Tests for the coordinator evidence analysis (scripts/ml/coordinator_impact.py). Run: python3 scripts/ml/test_coordinator_impact.py"""
import os
import random
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(__file__))
import coordinator_impact as ci  # noqa: E402

D = date(2026, 9, 1)
TODAY = date(2026, 11, 6)


def answers_for(acc_pre: float, acc_post: float, n: int = 10, ch: str = "bio12-ch05", seed: int = 0):
    r = random.Random(seed)
    pre = [(D - timedelta(days=1 + i % 20), ch, r.random() < acc_pre) for i in range(n)]
    post = [(D + timedelta(days=1 + i % 13), ch, r.random() < acc_post) for i in range(n)]
    return pre + post


def test_chapter_accuracy_windows_and_minimum():
    a = [(D - timedelta(days=3), "c", False)] * 5 + [(D + timedelta(days=3), "c", True)] * 5
    assert ci.chapter_accuracy(a, {"c"}, D) == 100.0
    assert ci.chapter_accuracy(a[:4] + a[5:], {"c"}, D) is None  # only 4 before
    late = [(D + timedelta(days=20), "c", True)] * 5
    assert ci.chapter_accuracy(a[:5] + late, {"c"}, D) is None  # after the 14-day window
    assert ci.chapter_accuracy(a, {"other"}, D) is None


def test_next_mock_and_missions():
    assert ci.next_mock([(D + timedelta(days=5), 300.0), (D + timedelta(days=10), 350.0)], D, 250.0) == 50.0
    assert ci.next_mock([(D + timedelta(days=40), 300.0)], D, 250.0) is None
    assert ci.next_mock([(D + timedelta(days=5), 300.0)], D, None) is None
    assert ci.missions_done([(D + timedelta(days=i), "done") for i in range(1, 10)], D) == 7.0


def test_windows_must_be_complete():
    assert ci.window_done(D, "chapter_accuracy", D + timedelta(days=14))
    assert not ci.window_done(D, "chapter_accuracy", D + timedelta(days=13))
    assert not ci.window_done(D, "next_mock", D + timedelta(days=20))


def test_effect_and_verdicts():
    # clear benefit: act improves 20 points, holdout 0
    rows = [(f"a{i}", "act", 20.0 + (i % 5)) for i in range(40)] + [(f"h{i}", "holdout", 0.0 + (i % 5)) for i in range(40)]
    e = ci.effect(rows)
    assert e["effect"] == 20.0 and e["low90"] > 0 and ci.verdict(e) == "helps"
    # harm
    e = ci.effect([(s, "act" if arm == "holdout" else "holdout", y) for s, arm, y in rows])
    assert ci.verdict(e) == "hurts"
    # same distribution → no clear difference
    r = random.Random(1)
    same = [(f"s{i}", "act" if i % 2 else "holdout", r.gauss(0, 10)) for i in range(200)]
    assert ci.verdict(ci.effect(same)) == "no_clear_difference"
    # too few → collecting, whatever the means say
    assert ci.verdict(ci.effect(rows[:10] + rows[40:50])) == "collecting"


def test_bootstrap_keeps_a_students_events_together():
    # the same 60 act outcomes: from 3 students (20 events each) vs from 60 students. Three students carry far less
    # evidence, so the interval must be much wider: events of one student are not counted as independent.
    vals = [0.0] * 20 + [30.0] * 20 + [60.0] * 20
    hold = [(f"h{i}", "holdout", 30.0 + (i % 3) - 1) for i in range(60)]
    clustered = ci.effect([(f"s{i // 20}", "act", v) for i, v in enumerate(vals)] + hold)
    independent = ci.effect([(f"s{i}", "act", v) for i, v in enumerate(vals)] + hold)
    assert clustered["effect"] == independent["effect"]
    assert (clustered["high90"] - clustered["low90"]) > 2 * (independent["high90"] - independent["low90"])


def test_analyse_end_to_end_and_safety_stop():
    trials, answers, missions = [], {}, {}
    for i in range(40):
        for arm, post in (("act", 0.8), ("holdout", 0.4)):
            s = f"{arm}{i}"
            trials.append({"student": s, "event": "mock_below_plan", "arm": arm, "day": D, "chapters": ["bio12-ch05"], "lastMock": 200.0})
            answers[s] = answers_for(0.4, post, seed=i)
            missions[s] = [(D + timedelta(days=1), "done")]
    trials.append({"student": "stu-private-9f3", "event": "student_message", "arm": "always", "day": D, "chapters": [], "lastMock": None})
    trials.append({"student": "y", "event": "checkpoint_missed", "arm": "act", "day": TODAY - timedelta(days=2), "chapters": ["c"], "lastMock": None})
    rec = ci.analyse(trials, answers, {}, missions, TODAY)
    row = next(r for r in rec["rows"] if r["event"] == "mock_below_plan" and r["primary"])
    assert row["verdict"] == "helps" and row["effect"] > 20
    assert rec["trials"]["waiting"] == 1 and rec["trials"]["always"] == 1
    assert rec["stopped"] == []
    assert "stu-private-9f3" not in str(rec) and "act0" not in str(rec)  # no student ids in the public record
    # the same data with the arms swapped → the change hurts → stop it
    for t in trials:
        if t["arm"] in ("act", "holdout"):
            t["arm"] = "holdout" if t["arm"] == "act" else "act"
    assert ci.analyse(trials, answers, {}, missions, TODAY)["stopped"] == ["mock_below_plan"]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
