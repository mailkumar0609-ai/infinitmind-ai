"""Self-tuning question bank + student ability (the "digital twin" scale). Weekly, from real answers only.

Rasch model: P(correct) = 1 / (1 + exp(-(theta_student - b_question))). Fitted by alternating Newton steps with a
normal prior on both (mean 0, sd 1.5), so a question or student with few answers stays near the middle instead of
jumping to an extreme. Discrimination = correlation between answering this question right and ability (point
biserial); a negative value with enough answers means strong students get it wrong more often than weak ones, which
almost always means a wrong key or a broken question.

Flags (only with MIN_N answers): negative_discrimination, too_easy (>97% right), too_hard (<5% right).
Nothing here changes marks or keys (CLAUDE.md rules 2 and 5); flags are evidence for the content health sweep.

usage: python3 scripts/ml/irt_fit.py [--dry-run]
needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (reads attempts.result, writes question_stats and
student_ability through the REST API).
"""
from __future__ import annotations

import json
import math
import os
import sys
import urllib.request
from collections import defaultdict

PRIOR_SD = 1.5
MIN_N = 30
ITERATIONS = 30


def sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, x))))


def fit(responses: list[tuple[str, str, int]]) -> tuple[dict[str, dict], dict[str, dict]]:
    """responses: (student_id, question_id, correct 0/1). Returns (questions, students)."""
    by_s: dict[str, list[tuple[str, int]]] = defaultdict(list)
    by_q: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for s, q, c in responses:
        by_s[s].append((q, c))
        by_q[q].append((s, c))
    theta = {s: 0.0 for s in by_s}
    b = {q: 0.0 for q in by_q}
    prec = 1.0 / PRIOR_SD**2
    for _ in range(ITERATIONS):
        for s, items in by_s.items():
            g = -prec * theta[s]
            h = -prec
            for q, c in items:
                p = sigmoid(theta[s] - b[q])
                g += c - p
                h -= p * (1 - p)
            theta[s] -= g / h
        for q, items in by_q.items():
            g = -prec * b[q]
            h = -prec
            for s, c in items:
                p = sigmoid(theta[s] - b[q])
                g += -(c - p)
                h -= p * (1 - p)
            b[q] -= g / h
    students = {}
    info: dict[str, float] = {}
    for s, items in by_s.items():
        info[s] = prec + sum(sigmoid(theta[s] - b[q]) * (1 - sigmoid(theta[s] - b[q])) for q, _ in items)
        students[s] = {"theta": round(theta[s], 4), "se": round(1 / math.sqrt(info[s]), 4), "n": len(items)}
    questions = {}
    for q, items in by_q.items():
        n = len(items)
        p_correct = sum(c for _, c in items) / n
        # "Rest" ability: remove this question's own pull on each student's estimate (one Newton step back), so a
        # broken question is compared with ability measured by the OTHER questions.
        rest = [theta[s] - (c - sigmoid(theta[s] - b[q])) / info[s] for s, c in items]
        disc = point_biserial([c for _, c in items], rest)
        flag = None
        if n >= MIN_N:
            if disc is not None and disc < 0:
                flag = "negative_discrimination"
            elif p_correct > 0.97:
                flag = "too_easy"
            elif p_correct < 0.05:
                flag = "too_hard"
        questions[q] = {"difficulty": round(b[q], 4), "discrimination": None if disc is None else round(disc, 4), "p_correct": round(p_correct, 4), "n": n, "flag": flag}
    return questions, students


def point_biserial(correct: list[int], ability: list[float]) -> float | None:
    n = len(correct)
    if n < 5:
        return None
    m = sum(ability) / n
    sd = math.sqrt(sum((a - m) ** 2 for a in ability) / n)
    p = sum(correct) / n
    if sd == 0 or p in (0, 1):
        return None
    m1 = sum(a for a, c in zip(ability, correct) if c) / sum(correct)
    return (m1 - m) / sd * math.sqrt(p / (1 - p))


# ---- database I/O (REST, service role) ----

def _req(method: str, path: str, body=None, headers=None):
    url = os.environ["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/") + "/rest/v1/" + path
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    h = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json", **(headers or {})}
    r = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(), headers=h)
    with urllib.request.urlopen(r, timeout=60) as resp:
        raw = resp.read()
        return json.loads(raw) if raw else None


def load_responses() -> list[tuple[str, str, int]]:
    out, start, page = [], 0, 1000
    while True:
        rows = _req("GET", f"attempts?select=student_id,result&result=not.is.null&order=id", headers={"Range": f"{start}-{start + page - 1}"})
        for a in rows or []:
            for q in (a["result"] or {}).get("questions", []):
                if q.get("outcome") in ("correct", "wrong"):
                    out.append((a["student_id"], q["questionId"], 1 if q["outcome"] == "correct" else 0))
        if not rows or len(rows) < page:
            return out
        start += page


def save(questions: dict, students: dict) -> None:
    up = {"Prefer": "resolution=merge-duplicates"}
    q_rows = [{"question_id": q, **v} for q, v in questions.items()]
    s_rows = [{"student_id": s, **v} for s, v in students.items()]
    for i in range(0, len(q_rows), 500):
        _req("POST", "question_stats?on_conflict=question_id", q_rows[i : i + 500], up)
    for i in range(0, len(s_rows), 500):
        _req("POST", "student_ability?on_conflict=student_id", s_rows[i : i + 500], up)


def main() -> None:
    if not os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or not os.environ.get("SUPABASE_SERVICE_ROLE_KEY"):
        print("skip: no database credentials")
        return
    responses = load_responses()
    questions, students = fit(responses)
    flagged = sum(1 for v in questions.values() if v["flag"])
    print(json.dumps({"responses": len(responses), "questions": len(questions), "students": len(students), "flagged": flagged}))
    if "--dry-run" not in sys.argv:
        save(questions, students)


if __name__ == "__main__":
    main()
