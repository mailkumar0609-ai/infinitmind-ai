"""Plain-language backtest of the live forecast model (recency, as used for `s7-recency-v3`).

For each test year Y the model sees ONLY papers from years < Y (same rule as s7_models.py), predicts the Biology
paper, and is then compared with what NEET Y actually asked. Prints, per year:
  * top-10 chapters: share of the year's Biology questions they contained (model vs random vs best possible)
  * top-40 concepts: same, at concept level
  * "high-probability" topics (calibrated chance >= 70%): how many we flagged and how many really appeared
  * "low-probability" topics (< 30%): how many still appeared (surprises)
  * questions per chapter: average miss (predicted vs actual number of questions)
  * the 3 chapters that surprised the model most
  * NCERT reading: share of the paper inside the top 25% / 50% of NCERT words (from section_backtest.csv)

usage: python3 scripts/forecast/backtest_report.py [years, default 2022,2023,2024,2025] [--csv out.csv]
"""
import csv, os, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))
import s7_models as s7  # noqa: E402
import backtest_frequency as bt  # noqa: E402  (path added by s7_models)

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = lambda *a: os.path.join(ROOT, 'data', 'processed', *a)  # noqa: E731
Q_PATHS = ','.join([P('biology_2007_2025.jsonl'), P('biology_2026_questions.jsonl')])
T_PATHS = ','.join([P('biology_tags.jsonl'), P('biology_tags_2026.jsonl'), P('biology_tags_book_1988_2006.jsonl'),
                    P('biology_tags_book_extra_papers.jsonl')])
HIGH, LOW = 0.70, 0.30


def year_report(ctx, preds, y):
    data, uni, co_ch, names = ctx['data'], ctx['universe'], ctx['co_ch'], ctx['names']
    d, n = data[y], data[y]['n']
    p = preds['recency'][y]
    pch = Counter()
    for c, s in p.items():
        pch[co_ch[c]] += s
    chapters = ctx['chapters']
    in_syllabus = sum(d['co'].get(c, 0) for c in uni) / n
    cal = s7.calibrated(preds, data, 'recency', y, n, uni)
    high = [c for c in uni if cal[c] >= HIGH]
    low = [c for c in uni if cal[c] < LOW]
    appeared = lambda c: d['co'].get(c, 0) > 0  # noqa: E731
    miss = {ch: d['ch'].get(ch, 0) - pch[ch] * n for ch in chapters}
    surprises = sorted(miss.items(), key=lambda kv: -kv[1])[:3]
    return {
        'year': y,
        'questions': n,
        'in_current_syllabus': in_syllabus,
        'ch10_model': bt.recall_at_k(dict(pch), d['ch'], n, 10),
        'ch10_random': 10 / len(chapters) * sum(d['ch'].get(ch, 0) for ch in chapters) / n,
        'ch10_best': bt.oracle_at_k(d['ch'], chapters, n, 10),
        'co40_model': bt.recall_at_k(p, d['co'], n, 40),
        'co40_random': 40 / len(uni) * in_syllabus,
        'co40_best': bt.oracle_at_k(d['co'], uni, n, 40),
        'high_flagged': len(high),
        'high_hit': sum(appeared(c) for c in high),
        'low_flagged': len(low),
        'low_hit': sum(appeared(c) for c in low),
        'chapter_mae_q': sum(abs(v) for v in miss.values()) / len(chapters),
        'chapters_within_2q': sum(abs(v) <= 2 for v in miss.values()) / len(chapters),
        'surprises': '; '.join(f'{names[ch]} +{v:.0f}' for ch, v in surprises if v >= 1),
    }


def section_rows(years):
    out = {}
    path = P('backtest', 'section_backtest.csv')
    if os.path.exists(path):
        for r in csv.DictReader(open(path)):
            if int(r['year']) in years and r['budget'] in ('0.25', '0.5'):
                out[(int(r['year']), r['budget'])] = (float(r['model']), float(r['random']))
    return out


def main(argv):
    years = [int(x) for x in (argv[0] if argv and not argv[0].startswith('--') else '2022,2023,2024,2025').split(',')]
    ctx = s7.build_ctx(Q_PATHS, T_PATHS)
    span = [t for t in range(s7.CAL_FROM, max(years) + 1) if t in ctx['data']]
    preds = {'recency': {t: s7.m_recency(ctx, t) for t in span}}
    rows = [year_report(ctx, preds, y) for y in years]
    sec = section_rows(years)
    pct = lambda x: f'{100 * x:.0f}%'  # noqa: E731
    print(f'Live model: recency, half-life {ctx["rec_hl"]} years; {len(ctx["chapters"])} chapters, {len(ctx["universe"])} concepts\n')
    for r in rows:
        y = r['year']
        print(f'NEET {y}  ({r["questions"]} Biology questions; {pct(r["in_current_syllabus"])} from today\'s syllabus)')
        print(f'  Top 10 chapters held  {pct(r["ch10_model"])} of the paper   (random {pct(r["ch10_random"])}, best possible {pct(r["ch10_best"])})')
        print(f'  Top 40 concepts held  {pct(r["co40_model"])} of the paper   (random {pct(r["co40_random"])}, best possible {pct(r["co40_best"])})')
        print(f'  High-probability (>=70%): {r["high_hit"]} of {r["high_flagged"]} appeared ({pct(r["high_hit"] / max(r["high_flagged"], 1))})')
        print(f'  Low-probability (<30%):   {r["low_hit"]} of {r["low_flagged"]} still appeared ({pct(r["low_hit"] / max(r["low_flagged"], 1))})')
        print(f'  Questions per chapter: average miss {r["chapter_mae_q"]:.1f}; {pct(r["chapters_within_2q"])} of chapters within ±2')
        for b, label in (('0.25', '25%'), ('0.5', '50%')):
            if (y, b) in sec:
                m, rnd = sec[(y, b)]
                print(f'  Reading the top {label} of NCERT (by our ranking) covered {pct(m)} of the paper (random {pct(rnd)})')
        if r['surprises']:
            print(f'  Biggest surprises (more questions than predicted): {r["surprises"]}')
        print()
    keys = ['ch10_model', 'ch10_random', 'ch10_best', 'co40_model', 'co40_random', 'co40_best']
    print('Average over', ', '.join(map(str, years)) + ':', '  '.join(f'{k} {pct(sum(r[k] for r in rows) / len(rows))}' for k in keys))
    hh = sum(r['high_hit'] for r in rows), sum(r['high_flagged'] for r in rows)
    lh = sum(r['low_hit'] for r in rows), sum(r['low_flagged'] for r in rows)
    print(f'High-probability hit rate {pct(hh[0] / max(hh[1], 1))} ({hh[0]}/{hh[1]}); low-probability surprise rate {pct(lh[0] / max(lh[1], 1))} ({lh[0]}/{lh[1]})')
    if '--csv' in argv:
        out = argv[argv.index('--csv') + 1]
        with open(out, 'w', newline='') as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
    return rows


if __name__ == '__main__':
    main(sys.argv[1:])
