"""S7: stronger concept-level forecasters, judged on the S6 rolling backtest (scripts/data/backtest_frequency.py).

Every prediction for year Y uses only papers from years < Y. Settings are tuned on 2016-2020 only;
2021-2025 is touched once, for the final score.

Models (each gives an expected share of the paper per current-syllabus concept, summing to 1)
  recency    S6 baseline: exponentially weighted share (half-life 12)
  hier       Bayesian-style shrinkage: concept share = blend of its own history and
             (chapter share x smoothed within-chapter split). Helps rarely-asked concepts.
  hazard     Poisson GLM on history features incl. years since last asked ("is it due?")
  lgbm       LightGBM (Poisson objective) on the same features
  ensemble   mean of the four
Probability of >= 1 question = 1 - exp(-expected), then isotonic calibration fitted only on
earlier years' out-of-sample predictions (suffix _cal).

usage: python3 scripts/forecast/s7_models.py data/processed/biology_2007_2025.jsonl \
           data/processed/biology_tags.jsonl,data/processed/biology_tags_2026.jsonl data/processed/backtest
"""
import csv, math, os, sys, warnings
from collections import Counter, defaultdict

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'data'))
import backtest_frequency as bt  # noqa: E402

warnings.filterwarnings('ignore')
VAL_YEARS = list(range(2016, 2021))
TEST_YEARS = bt.TEST_YEARS
HOLDOUT_YEARS = [2026]      # tagged after every modelling choice was made: a truly unseen paper
FIRST_TARGET = 2010          # learned models train on target years >= this (needs >= 3 history years)
CAL_FROM = 2012              # calibrators learn from out-of-sample predictions of years >= this
BASE = ['recency', 'hier', 'hazard', 'lgbm']
MODEL_VERSION = 's7-{}-v3'  # v2: + 1988-2006 book papers; v3: 6 deleted NCERT sub-topics excluded
HL_CANDIDATES = (2, 4, 6, 8, 12, 16, 24, 40)  # recency half-life, picked on validation years
# Questions per subject group in one NEET paper (src/config/neetPattern.ts NEET_UG_PATTERN: 45 per subject)
PAPER = {'biology': 90, 'physics': 45, 'chemistry': 45}


# ── features ────────────────────────────────────────────────────────────────
def rec_share(data, year, level, hl):
    """Recency-weighted share per topic using years < year (unrestricted)."""
    acc, tot = Counter(), 0.0
    for y in data:
        if y < year:
            w = 0.5 ** ((year - 1 - y) / hl)
            tot += w
            for k, v in data[y][level].items():
                acc[k] += w * v / data[y]['n']
    return {k: v / tot for k, v in acc.items()} if tot else {}


def features(data, year, universe, co_ch, n_in_ch):
    """One feature row per concept, using only years < year."""
    past = sorted(y for y in data if y < year)
    r2, r4, r12 = (rec_share(data, year, 'co', h) for h in (2, 4, 12))
    ch12 = rec_share(data, year, 'ch', 12)
    rows = []
    for c in universe:
        hits = [y for y in past if data[y]['co'].get(c, 0) > 0]
        gap = min(year - max(hits), 15) if hits else 15
        last3 = sum(data[y]['co'].get(c, 0) for y in past[-3:])
        rate = [data[y]['co'].get(c, 0) / data[y]['n'] for y in past]
        slope = np.polyfit(range(len(rate[-8:])), rate[-8:], 1)[0] if len(rate) >= 3 else 0.0
        rows.append([r2.get(c, 0), r4.get(c, 0), r12.get(c, 0), ch12.get(co_ch[c], 0) / n_in_ch[co_ch[c]],
                     math.log(r12.get(c, 0) + 1e-3), gap, last3, len(hits) / max(len(past), 1), slope,
                     data[past[-1]]['co'].get(c, 0)])
    return np.array(rows)


FEATURE_NAMES = ['rec2', 'rec4', 'rec12', 'chapter_rec12_per_concept', 'log_rec12', 'years_since_asked',
                 'count_last3', 'hit_rate', 'trend8', 'count_last_year']


# ── models ─────────────────────────────────────────────────────────────────
def normalise(vec, universe):
    # a learned model can overflow on an out-of-range feature: cap each expected count at a whole paper
    vec = np.clip(np.nan_to_num(np.asarray(vec, float), nan=1e-6, posinf=90.0), 1e-6, 90.0)
    return dict(zip(universe, vec / vec.sum()))


def m_recency(ctx, year):
    return bt.predict('recency', ctx['data'], year, 'co', ctx['universe'], ctx.get('rec_hl', 12))


def m_hier(ctx, year, w=None, alpha=None, hl=None):
    p = ctx['hier_params'] if w is None else (w, alpha, hl)
    w, alpha, hl = p
    data, uni, co_ch = ctx['data'], ctx['universe'], ctx['co_ch']
    co, ch = rec_share(data, year, 'co', hl), rec_share(data, year, 'ch', hl)
    by_ch = defaultdict(list)
    for c in uni:
        by_ch[co_ch[c]].append(c)
    out = []
    for c in uni:
        sib = by_ch[co_ch[c]]
        within = (co.get(c, 0) + alpha / len(sib) * 0.01) / (sum(co.get(s, 0) for s in sib) + alpha * 0.01)
        out.append(w * co.get(c, 0) + (1 - w) * ch.get(co_ch[c], 0) * within)
    return normalise(np.array(out), uni)


def training_set(ctx, year):
    X, y = [], []
    for t in range(ctx.get('first_target', FIRST_TARGET), year):
        if t not in ctx['data']:
            continue
        X.append(ctx['feat'](t))
        d = ctx['data'][t]
        y.append([d['co'].get(c, 0) * ctx.get('paper', 90) / d['n'] for c in ctx['universe']])
    return np.vstack(X), np.concatenate(y)


def m_hazard(ctx, year):
    from sklearn.linear_model import PoissonRegressor
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    X, y = training_set(ctx, year)
    m = make_pipeline(StandardScaler(), PoissonRegressor(alpha=1.0, max_iter=1000)).fit(X, y)
    return normalise(m.predict(ctx['feat'](year)), ctx['universe'])


def m_lgbm(ctx, year):
    import lightgbm as lgb
    X, y = training_set(ctx, year)
    m = lgb.LGBMRegressor(objective='poisson', n_estimators=300, learning_rate=0.03, num_leaves=7,
                          min_child_samples=30, subsample=0.8, subsample_freq=1, colsample_bytree=0.8,
                          reg_lambda=1.0, random_state=2026, verbose=-1).fit(X, y)
    return normalise(m.predict(ctx['feat'](year)), ctx['universe'])


MODELS = {'recency': m_recency, 'hier': m_hier, 'hazard': m_hazard, 'lgbm': m_lgbm}


def tune_hier(ctx):
    best = None
    for w in (0.0, 0.25, 0.5, 0.75, 1.0):
        for alpha in (0.3, 1, 3, 10):
            for hl in (4, 8, 12, 20, 40):
                s = np.mean([bt.brier(m_hier(ctx, y, w, alpha, hl), ctx['data'][y]['co'], ctx['data'][y]['n'])
                             for y in VAL_YEARS])
                if best is None or s < best[0]:
                    best = (s, (w, alpha, hl))
    return best[1]


# ── calibration ────────────────────────────────────────────────────────────
def raw_p(pred, n):
    return {c: bt.p_appear(s, n) for c, s in pred.items()}


def calibrated(preds, data, model, year, n, universe):
    """Isotonic map raw p -> observed appearance, fitted on years CAL_FROM..year-1 only."""
    from sklearn.isotonic import IsotonicRegression
    xs, ys = [], []
    for t in range(CAL_FROM, year):
        if t in data:
            for c, p in raw_p(preds[model][t], data[t]['n']).items():
                xs.append(p)
                ys.append(1 if data[t]['co'].get(c, 0) > 0 else 0)
    iso = IsotonicRegression(y_min=0.01, y_max=0.99, out_of_bounds='clip').fit(xs, ys)
    rp = raw_p(preds[model][year], n)
    return dict(zip(universe, iso.predict([rp[c] for c in universe])))


def brier_p(probs, actual):
    return sum((p - (1 if actual.get(c, 0) > 0 else 0)) ** 2 for c, p in probs.items()) / len(probs)


def logloss_p(probs, actual):
    e = 1e-6
    return -sum(math.log(p + e) if actual.get(c, 0) > 0 else math.log(1 - p + e) for c, p in probs.items()) / len(probs)


# ── driver ─────────────────────────────────────────────────────────────────
def build_ctx(q_path, t_path, subject='biology'):
    cur_ch, cur_co, co_ch, names = bt.syllabus(subject)
    data = bt.load(q_path, t_path, None if subject == 'biology' else subject)
    n_in_ch = Counter(co_ch[c] for c in cur_co)
    ctx = dict(data=data, universe=cur_co, chapters=cur_ch, co_ch=co_ch, names=names, paper=PAPER[subject])
    cache = {}

    def feat(year):
        if year not in cache:
            cache[year] = features(data, year, cur_co, co_ch, n_in_ch)
        return cache[year]
    ctx['feat'] = feat
    ctx['rec_hl'] = bt.pick_half_life(data, cur_co, HL_CANDIDATES)
    ctx['first_target'] = max(min(data) + 3, 1991)
    ctx['hier_params'] = tune_hier(ctx)
    return ctx


def all_predictions(ctx, years):
    preds = defaultdict(dict)
    for y in years:
        for m, fn in MODELS.items():
            preds[m][y] = fn(ctx, y)
        preds['ensemble'][y] = {c: np.mean([preds[m][y][c] for m in BASE]) for c in ctx['universe']}
    return preds


def score(ctx, preds, years):
    data, uni, co_ch = ctx['data'], ctx['universe'], ctx['co_ch']
    rows = []
    for y in years:
        d, n = data[y], data[y]['n']
        for m in preds:
            p = preds[m][y]
            pch = Counter()
            for c, s in p.items():
                pch[co_ch[c]] += s
            base = dict(model=m, year=y)
            for k in bt.CO_K:
                rows.append({**base, 'metric': f'co_recall@{k}', 'value': bt.recall_at_k(p, d['co'], n, k)})
            for k in bt.CH_K:
                rows.append({**base, 'metric': f'ch_recall@{k}', 'value': bt.recall_at_k(dict(pch), d['ch'], n, k)})
            rows.append({**base, 'metric': 'co_brier_raw', 'value': brier_p(raw_p(p, n), d['co'])})
            cal = calibrated(preds, data, m, y, n, uni)
            rows.append({**base, 'metric': 'co_brier_cal', 'value': brier_p(cal, d['co'])})
            rows.append({**base, 'metric': 'co_logloss_cal', 'value': logloss_p(cal, d['co'])})
    return rows


def mean_by(rows, years):
    acc = defaultdict(list)
    for r in rows:
        if r['year'] in years:
            acc[(r['model'], r['metric'])].append(r['value'])
    return {k: float(np.mean(v)) for k, v in acc.items()}


def choose(val):
    """Winner = lowest calibrated concept Brier on validation years; ties (<0.002) go to the simpler model."""
    order = ['recency', 'hier', 'hazard', 'ensemble', 'lgbm']  # simplest first
    best = min(order, key=lambda m: val[(m, 'co_brier_cal')])
    for m in order:
        if val[(m, 'co_brier_cal')] - val[(best, 'co_brier_cal')] < 0.002:
            return m
    return best


def run(q_path, t_path, outdir, subject='biology'):
    os.makedirs(outdir, exist_ok=True)
    ctx = build_ctx(q_path, t_path, subject)
    data = ctx['data']
    nxt = max(data) + 1
    years = [y for y in range(CAL_FROM, nxt) if y in data]
    preds = all_predictions(ctx, years + [nxt])
    hold = [y for y in HOLDOUT_YEARS if y in data]
    rows = score(ctx, preds, VAL_YEARS + TEST_YEARS + hold)  # earlier years only feed the calibrators
    val, test, hout = mean_by(rows, VAL_YEARS), mean_by(rows, TEST_YEARS), mean_by(rows, hold)
    winner = choose(val)
    with open(f'{outdir}/s7_by_year.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['model', 'year', 'metric', 'value'])
        w.writeheader()
        for r in rows:
            if r['year'] in VAL_YEARS + TEST_YEARS + hold:
                w.writerow({**r, 'value': round(r['value'], 4)})
    metrics = sorted({r['metric'] for r in rows})
    with open(f'{outdir}/s7_summary.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['model', 'metric', 'validation_2016_2020', 'test_2021_2025', 'holdout_2026'])
        for m in preds:
            for k in metrics:
                w.writerow([m, k, round(val[(m, k)], 4), round(test[(m, k)], 4), round(hout[(m, k)], 4) if hout else ''])
    # forecast for the next exam from the winner, calibrated on every past year
    n90 = ctx['paper']
    probs = calibrated(preds, data, winner, nxt, n90, ctx['universe'])
    version = MODEL_VERSION.format(winner)
    fc = []
    for c in ctx['universe']:
        fc.append(dict(model_version=version, target_year=nxt, concept_id=c,
                       probability=round(float(probs[c]), 4), expected_questions=round(float(preds[winner][nxt][c] * n90), 3)))
    fc.sort(key=lambda r: (-r['expected_questions'], r['concept_id']))
    with open(f'{outdir}/forecast_{nxt}_{winner}.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['rank', 'concept_id', 'concept', 'chapter', 'expected_questions', 'probability', 'model_version', 'target_year'])
        w.writeheader()
        for i, r in enumerate(fc, 1):
            w.writerow(dict(rank=i, concept=ctx['names'][r['concept_id']], chapter=ctx['names'][ctx['co_ch'][r['concept_id']]], **r))
    # calibration table for the winner on test years
    bins = defaultdict(lambda: [0, 0, 0.0])
    for y in TEST_YEARS:
        cal = calibrated(preds, data, winner, y, data[y]['n'], ctx['universe'])
        for c, p in cal.items():
            b = min(int(p * 5), 4)
            bins[b][0] += 1
            bins[b][1] += 1 if data[y]['co'].get(c, 0) > 0 else 0
            bins[b][2] += p
    with open(f'{outdir}/s7_calibration_{winner}.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['predicted_band', 'concepts', 'mean_predicted', 'observed_rate'])
        for b in range(5):
            k, h, s = bins[b]
            w.writerow([f'{b*20}-{b*20+20}%', k, round(s / k, 3) if k else '', round(h / k, 3) if k else ''])
    return dict(ctx=ctx, val=val, test=test, hold=hout, winner=winner, forecast=fc, preds=preds)


if __name__ == '__main__':
    res = run(*sys.argv[1:4])
    print('recency half-life:', res['ctx']['rec_hl'], ' hier params (w, alpha, half_life):', res['ctx']['hier_params'], ' winner:', res['winner'])
    keys = ['co_brier_cal', 'co_brier_raw', 'co_logloss_cal', 'co_recall@20', 'co_recall@40', 'ch_recall@10']
    for label, s in (('VALIDATION 2016-2020', res['val']), ('TEST 2021-2025', res['test']), ('HOLDOUT 2026', res['hold'])):
        if not s:
            continue
        print(label)
        for m in ['recency', 'hier', 'hazard', 'lgbm', 'ensemble']:
            print(f'  {m:9s}', '  '.join(f'{k}={s[(m, k)]:.4f}' for k in keys))
