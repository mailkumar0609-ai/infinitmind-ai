"""Line-repeat test: does NEET re-ask the same NCERT lines / paragraphs, and does ranking NCERT at line or paragraph
level beat today's section-level ranking for the same amount of reading?

Rolling, no peeking: for test year Y every score uses only questions from years < Y. Tiers in ncert_lines.jsonl
(gold/high/...) are NOT used, because they were built from all years; everything is recomputed from the links.

Target: a question is "covered" if the NCERT line it is linked to (question_lines.jsonl, TF-IDF inside its linked
passage) is inside the reading list. Only linked questions count (about 80 per year; unlinked ones are mostly
removed topics or weak matches).

Rankings (density = recency-weighted past questions per word, half-life 8 like the live model):
  section    today's method (section_forecast.py idea)
  paragraph  NCERT passage (chunk)
  line       single sentence
  mix        a*line + b*paragraph + c*section densities; a, b, c chosen on 2017-2021 only
Ties (equal score) are ordered by book order, the same for every model.

usage: python3 scripts/forecast/line_repeat_test.py [--csv out.csv]
"""
import csv, itertools, json, os, sys
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
DP = lambda f: os.path.join(ROOT, 'data', 'processed', f)  # noqa: E731
HALF_LIFE = 8
VAL_YEARS = list(range(2017, 2022))
TEST_YEARS = list(range(2022, 2027))
BUDGETS = (0.05, 0.10, 0.25, 0.50)
MIX_GRID = [0, 0.25, 0.5, 1, 2, 4]


def load():
    lines = [json.loads(l) for l in open(DP('ncert_lines.jsonl'))]
    for i, l in enumerate(lines):
        l['words'] = max(1, len(l['text'].split()))
        l['order'] = i
    by_id = {l['id']: l for l in lines}
    links = []
    for r in map(json.loads, open(DP('question_lines.jsonl'))):
        l = by_id.get(r['line_id'])
        if l:
            links.append({'year': int(r['question_id'][:4]), 'line': l['id'], 'chunk': l['chunk_id'], 'section': l['section_id']})
    return lines, links


def densities(lines, links, year):
    """Recency-weighted past-question density per line, paragraph, section (years < year only)."""
    w = {lvl: Counter() for lvl in ('line', 'chunk', 'section')}
    for k in links:
        if k['year'] < year:
            wt = 0.5 ** ((year - 1 - k['year']) / HALF_LIFE)
            for lvl in w:
                w[lvl][k[lvl]] += wt
    words = {lvl: Counter() for lvl in ('line', 'chunk', 'section')}
    for l in lines:
        words['line'][l['id']] += l['words']
        words['chunk'][l['chunk_id']] += l['words']
        words['section'][l['section_id']] += l['words']
    d = {}
    for l in lines:
        d[l['id']] = tuple(w[lvl][key] / words[lvl][key] for lvl, key in (('line', l['id']), ('chunk', l['chunk_id']), ('section', l['section_id'])))
    return d


def coverage(lines, score, targets, budget):
    """Share of target lines inside the top `budget` share of words when lines are read in score order."""
    total = sum(l['words'] for l in lines)
    picked, used = set(), 0
    for l in sorted(lines, key=lambda l: (-score[l['id']], l['order'])):
        if used + l['words'] > budget * total:
            break
        picked.add(l['id'])
        used += l['words']
    return sum(t in picked for t in targets) / len(targets) if targets else 0.0


def model_scores(d, a, b, c):
    return {k: a * v[0] + b * v[1] + c * v[2] for k, v in d.items()}


def tune_mix(lines, dens, targets):
    """Mix weights (line, paragraph, section) with the best mean coverage at 10% and 25% budgets over VAL_YEARS."""
    best = None
    for a, b, c in itertools.product(MIX_GRID, repeat=3):
        if a == b == c == 0:
            continue
        s = sum(coverage(lines, model_scores(dens[y], a, b, c), targets[y], bud) for y in VAL_YEARS for bud in (0.10, 0.25))
        if best is None or s > best[0] + 1e-9:
            best = (s, (a, b, c))
    return best[1]


def run(argv):
    lines, links = load()
    years = sorted({k['year'] for k in links})
    dens = {y: densities(lines, links, y) for y in VAL_YEARS + TEST_YEARS}
    targets = {y: [k['line'] for k in links if k['year'] == y] for y in years}

    # 1) repeat rates
    total_words = sum(l['words'] for l in lines)
    words_of = {lvl: Counter() for lvl in ('line', 'chunk', 'section')}
    for l in lines:
        words_of['line'][l['id']] += l['words']
        words_of['chunk'][l['chunk_id']] += l['words']
        words_of['section'][l['section_id']] += l['words']
    print('1) REPEATS — share of the year\'s linked questions that hit a line / paragraph asked in ANY earlier year')
    print('   (and how much of NCERT those earlier-asked units make up)')
    rep_rows = []
    for y in TEST_YEARS:
        cur = [k for k in links if k['year'] == y]
        row = {'year': y, 'linked_questions': len(cur)}
        for lvl in ('line', 'chunk'):
            seen = {k[lvl] for k in links if k['year'] < y}
            row[f'{lvl}_repeat'] = sum(k[lvl] in seen for k in cur) / len(cur)
            row[f'{lvl}_share_of_ncert'] = sum(words_of[lvl][u] for u in seen) / total_words
        rep_rows.append(row)
        print(f'   {y}: {len(cur)} questions | same LINE asked before {row["line_repeat"]:.0%} (those lines = {row["line_share_of_ncert"]:.0%} of NCERT)'
              f' | same PARAGRAPH {row["chunk_repeat"]:.0%} (= {row["chunk_share_of_ncert"]:.0%} of NCERT)')

    # 2) tune the mix on validation years only
    mix = tune_mix(lines, dens, targets)
    models = {'section': (0, 0, 1), 'paragraph': (0, 1, 0), 'line': (1, 0, 0), 'mix': mix}
    print(f'\n2) READING-LIST RACE (test years {TEST_YEARS[0]}-{TEST_YEARS[-1]}; mix weights line/paragraph/section = {mix}, chosen on {VAL_YEARS[0]}-{VAL_YEARS[-1]})')
    out = []
    for y in TEST_YEARS:
        for name, (a, b, c) in models.items():
            sc = model_scores(dens[y], a, b, c)
            for bud in BUDGETS:
                out.append({'year': y, 'model': name, 'budget': bud, 'coverage': coverage(lines, sc, targets[y], bud)})
    print('   share of questions whose NCERT line was in the reading list (mean over test years; random = the budget)')
    print('   budget   ' + '  '.join(f'{m:>9s}' for m in models) + '     random')
    for bud in BUDGETS:
        vals = [sum(r['coverage'] for r in out if r['model'] == m and r['budget'] == bud) / len(TEST_YEARS) for m in models]
        print(f'   {bud:>5.0%}    ' + '  '.join(f'{v:>9.0%}' for v in vals) + f'     {bud:>6.0%}')
    print('\n   per year at 25% budget:')
    for y in TEST_YEARS:
        print(f'   {y}: ' + '  '.join(f'{m} {next(r["coverage"] for r in out if r["year"] == y and r["model"] == m and r["budget"] == 0.25):.0%}' for m in models))
    if '--csv' in argv:
        path = argv[argv.index('--csv') + 1]
        with open(path, 'w', newline='') as f:
            wr = csv.DictWriter(f, fieldnames=['year', 'model', 'budget', 'coverage'])
            wr.writeheader()
            wr.writerows(out)
    return rep_rows, out, mix


if __name__ == '__main__':
    run(sys.argv[1:])
