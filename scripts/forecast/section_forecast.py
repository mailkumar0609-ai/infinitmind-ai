"""Section-level forecast and study order ("study plan") from NCERT sections.

For each current NCERT section: recency-weighted share of past questions (half-life 8 years, same as the concept
model), expected questions in a 90-question Biology paper, P(at least one) = 1 - exp(-expected), and density =
expected questions per 1,000 NCERT words. Sections are ranked by density, so the study order gives the most
questions per page read first.

Backtest (rolling, each year sees only earlier papers): share of the paper covered when a student studies the top
X% of NCERT words in this order, against random order and perfect hindsight.

usage: python3 scripts/forecast/section_forecast.py data/processed/ncert_sections.jsonl \
           data/processed/question_sections.jsonl data/processed/backtest
"""
import csv, json, math, os, sys
from collections import Counter, defaultdict

HALF_LIFE = 8
MIN_WORDS = 30
PAPER = 90
BUDGETS = (0.10, 0.25, 0.40, 0.50, 0.60, 0.75)
TEST_YEARS = list(range(2021, 2027))
MODEL_VERSION = 'sec-recency-v1'


def load(sections_path, qs_path):
    sections = {s['id']: s for s in map(json.loads, open(sections_path)) if s['words'] >= MIN_WORDS}
    by_year = defaultdict(list)
    for r in map(json.loads, open(qs_path)):
        by_year[r['year']].append(r)
    return sections, dict(by_year)


def shares(rows):
    c = Counter(r['section_id'] for r in rows if r['section_id'])
    return {k: v / len(rows) for k, v in c.items()}


def predict(by_year, target, half_life=HALF_LIFE):
    acc, tot = Counter(), 0.0
    for y, rows in by_year.items():
        if y < target:
            w = 0.5 ** ((target - 1 - y) / half_life)
            tot += w
            for k, v in shares(rows).items():
                acc[k] += w * v
    return {k: v / tot for k, v in acc.items()} if tot else {}


def study_order(pred, sections):
    return sorted(sections, key=lambda s: (-pred.get(s, 0.0) / sections[s]['words'], s))


def coverage(order, sections, actual, n, budgets=BUDGETS):
    """Share of the paper's n questions covered after reading the first X% of words of `order` (linear inside a section)."""
    total = sum(s['words'] for s in sections.values())
    pts, cw, cq = [(0.0, 0.0)], 0, 0
    for s in order:
        cw += sections[s]['words']
        cq += actual.get(s, 0)
        pts.append((cw / total, cq / n))
    out = {}
    for b in budgets:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            if x1 >= b:
                out[b] = y0 + (y1 - y0) * ((b - x0) / (x1 - x0) if x1 > x0 else 1)
                break
    return out


def backtest(sections, by_year):
    rows = []
    for y in TEST_YEARS:
        if y not in by_year:
            continue
        n = len(by_year[y])
        actual = Counter(r['section_id'] for r in by_year[y] if r['section_id'] in sections)
        in_books = sum(actual.values()) / n
        model = coverage(study_order(predict(by_year, y), sections), sections, actual, n)
        hind = coverage(sorted(sections, key=lambda s: -actual.get(s, 0) / sections[s]['words']), sections, actual, n)
        for b in BUDGETS:
            rows.append(dict(year=y, budget=b, model=model[b], random=b * in_books, hindsight=hind[b]))
    return rows


def run(sections_path, qs_path, outdir, paper=PAPER):
    """paper = questions of this subject group in one NEET paper (90 Biology, 45 Physics, 45 Chemistry)."""
    os.makedirs(outdir, exist_ok=True)
    sections, by_year = load(sections_path, qs_path)
    bt = backtest(sections, by_year)
    with open(f'{outdir}/section_backtest.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['year', 'budget', 'model', 'random', 'hindsight'])
        w.writeheader()
        for r in bt:
            w.writerow({k: round(v, 4) if isinstance(v, float) else v for k, v in r.items()})
    target = max(by_year) + 1
    pred = predict(by_year, target)
    order = study_order(pred, sections)
    total = sum(s['words'] for s in sections.values())
    plan, cw = [], 0
    for rank, s in enumerate(order, 1):
        cw += sections[s]['words']
        exp_q = pred.get(s, 0.0) * paper
        plan.append(dict(study_rank=rank, section_id=s, chapter_id=sections[s]['chapter_id'], section_no=sections[s]['number'],
                         title=sections[s]['title'], words=sections[s]['words'], expected_questions=round(exp_q, 3),
                         probability=round(1 - math.exp(-exp_q), 4), questions_per_1000_words=round(exp_q / sections[s]['words'] * 1000, 3),
                         cumulative_word_share=round(cw / total, 4), model_version=MODEL_VERSION, target_year=target))
    with open(f'{outdir}/study_plan_{target}.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(plan[0]))
        w.writeheader()
        w.writerows(plan)
    return bt, plan


if __name__ == '__main__':
    bt, plan = run(*sys.argv[1:4])
    print('mean over', sorted({r['year'] for r in bt}))
    for b in BUDGETS:
        rs = [r for r in bt if r['budget'] == b]
        print(f"study {int(b*100):2d}% of NCERT words -> model {sum(r['model'] for r in rs)/len(rs):.0%}  "
              f"random {sum(r['random'] for r in rs)/len(rs):.0%}  hindsight {sum(r['hindsight'] for r in rs)/len(rs):.0%}")
    print('sections', len(plan), 'target', plan[0]['target_year'])
