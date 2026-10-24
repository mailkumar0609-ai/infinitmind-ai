"""Setter model: a learned line ranking (LightGBM) for one subject, the challenger to the fixed "mix" in the pipeline.

Each NCERT line gets features built ONLY from papers before the target year, then a classifier trained on the years
before that predicts whether the line will be asked; lines are read in order of P(asked) per word. Features (from the
2015-2026 source trace, docs/SETTER_PATTERNS.md):
  past questions on the line / paragraph / section / chapter at three recency half-lives (3, 8, 20 years), per word
  and in total; years since each of those was last asked (repeat gaps); book density (NCERT exercises, examples and
  Exemplar problems per paragraph, book_signal.py); the kind of line (length, numbers, "e.g." lists, names,
  definitions, table/figure mentions, position in the paragraph).
Blind test 2016-2026 (paper level): Physics top 25% of NCERT 62% -> 67%, top 50% 77% -> 82%; Chemistry and Biology
about the same as the mix, so the pipeline keeps the mix there unless the setter model wins on the test years.

These are high-probability lines to read first, not predicted questions.
"""
import re
from collections import defaultdict

import numpy as np

MODEL_VERSION = "line-setter-v1"
HALF_LIVES = (3, 8, 20)
TRAIN_YEARS = 10
PARAMS = dict(n_estimators=300, learning_rate=0.03, num_leaves=15, min_child_samples=50, subsample=0.8,
              subsample_freq=1, colsample_bytree=0.8, verbose=-1, random_state=0, n_jobs=1, deterministic=True)


class SetterModel:
    def __init__(self, lines, links, book=None):
        self.lines, self.links = lines, links
        self.N = len(lines)
        self.idx = {l["id"]: i for i, l in enumerate(lines)}
        self.words = np.array([max(1, l["words"]) for l in lines], float)
        self.groups = {}
        for key in ("chunk_id", "section_id", "chapter_id"):
            ids = sorted({l[key] for l in lines})
            m = {x: i for i, x in enumerate(ids)}
            self.groups[key] = (np.array([m[l[key]] for l in lines]), len(ids))
        self.gw = {k: np.bincount(g, weights=self.words, minlength=n) for k, (g, n) in self.groups.items()}
        b = np.array([(book or {}).get(l["id"], 0.0) for l in lines])
        text = [l["text"] for l in lines]
        T = lambda f: np.array([f(t) for t in text], float)  # noqa: E731
        self.static = np.column_stack([
            self.words, T(lambda t: len(re.findall(r"\d", t))), T(lambda t: "e.g" in t or "for example" in t.lower()),
            T(lambda t: t.count(",")), T(lambda t: len(re.findall(r"\b[A-Z][a-z]{3,}", t))),
            T(lambda t: bool(re.search(r"\b(called|known as|termed|is defined|refers to)\b", t))),
            T(lambda t: bool(re.search(r"\b(table|fig|figure)\b", t, re.I))),
            np.array([l.get("seq", 0) for l in lines], float), self.gw["chunk_id"][self.groups["chunk_id"][0]], b,
            b * self.gw["chunk_id"][self.groups["chunk_id"][0]],
        ])
        self.hits = defaultdict(lambda: np.zeros(self.N))
        for k in links:
            if k["line"] in self.idx:
                self.hits[k["year"]][self.idx[k["line"]]] += 1
        self.years = sorted(self.hits)

    def features(self, year):
        """Features for target `year` from questions of earlier years only."""
        past = [y for y in self.years if y < year]
        cols = []
        for hl in HALF_LIVES:
            h = sum(self.hits[y] * 0.5 ** ((year - 1 - y) / hl) for y in past) if past else np.zeros(self.N)
            cols.append(h / self.words)
            for k, (g, n) in self.groups.items():
                s = np.bincount(g, weights=h, minlength=n)
                cols += [(s / self.gw[k])[g], s[g]]
        for g, n in [(np.arange(self.N), self.N)] + list(self.groups.values()):
            last = np.full(n, -1.0)
            for y in past:
                last[np.bincount(g, weights=self.hits[y], minlength=n) > 0] = y
            cols.append(np.where(last < 0, 60, year - last)[g])
        recent = [y for y in past if y >= year - 3]
        r = sum(self.hits[y] for y in recent) if recent else np.zeros(self.N)
        for g, n in self.groups.values():
            cols.append(np.bincount(g, weights=r, minlength=n)[g])
        return np.column_stack(cols + [self.static])

    def scores(self, year):
        """{line_id: P(asked) per word} for `year`, trained on up to TRAIN_YEARS earlier years (each with its own past)."""
        import lightgbm as lgb

        train = [y for y in self.years if year - TRAIN_YEARS <= y < year and y >= self.years[0] + 3]
        X = np.vstack([self.features(y) for y in train])
        y = np.concatenate([(self.hits[t] > 0).astype(int) for t in train])
        model = lgb.LGBMClassifier(**PARAMS).fit(X, y)
        p = model.predict_proba(self.features(year))[:, 1] / self.words
        return {l["id"]: float(p[i]) for i, l in enumerate(self.lines)}
