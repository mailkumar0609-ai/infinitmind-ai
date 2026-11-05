import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from irt_fit import fit, sigmoid  # noqa: E402
from experiment_report import MIN_PER_ARM, decide  # noqa: E402


def test_rasch_recovers_order_and_flags_broken_key():
    rnd = random.Random(1)
    students = {f"s{i}": rnd.gauss(0, 1) for i in range(300)}
    true_b = {"easy": -1.5, "mid": 0.0, "hard": 1.5}
    resp = []
    for s, th in students.items():
        for q, b in true_b.items():
            resp.append((s, q, 1 if rnd.random() < sigmoid(th - b) else 0))
        # "broken": a wrong key, so strong students are marked wrong more often
        resp.append((s, "broken", 1 if rnd.random() < sigmoid(-(th)) else 0))
    qs, ss = fit(resp)
    assert qs["easy"]["difficulty"] < qs["mid"]["difficulty"] < qs["hard"]["difficulty"]
    assert qs["broken"]["flag"] == "negative_discrimination"
    assert qs["mid"]["flag"] is None
    best = max(students, key=students.get)
    worst = min(students, key=students.get)
    assert ss[best]["theta"] > ss[worst]["theta"]


def test_few_answers_stay_near_the_middle_and_unflagged():
    qs, ss = fit([("a", "q", 1), ("b", "q", 1)])
    assert abs(qs["q"]["difficulty"]) < 2
    assert qs["q"]["flag"] is None
    assert qs["q"]["discrimination"] is None


def test_experiment_needs_enough_students_and_a_clear_gap():
    small = {"a": [1.0] * 10, "b": [0.0] * 10}
    assert decide(small)[0] is None
    rnd = random.Random(2)
    clear = {"a": [rnd.gauss(3, 1) for _ in range(MIN_PER_ARM)], "b": [rnd.gauss(1, 1) for _ in range(MIN_PER_ARM)]}
    assert decide(clear)[0] == "a"
    same = {"a": [rnd.gauss(1, 1) for _ in range(MIN_PER_ARM)], "b": [rnd.gauss(1, 1) for _ in range(MIN_PER_ARM)]}
    assert decide(same)[0] is None


if __name__ == "__main__":
    test_rasch_recovers_order_and_flags_broken_key()
    test_few_answers_stay_near_the_middle_and_unflagged()
    test_experiment_needs_enough_students_and_a_clear_gap()
    print("ok")
