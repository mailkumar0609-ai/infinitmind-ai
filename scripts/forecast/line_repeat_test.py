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

usage: python3 scripts/forecast/line_repeat_test.py [--subject physics|chemistry] [--csv out.csv]
(no --subject = Biology)
"""
import csv, itertools, json, os, sys
from collections import Counter, defaultdict
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'))
from ai_links import ai_links  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
DP = lambda f: os.path.join(ROOT, 'data', 'processed', f)  # noqa: E731
HALF_LIFE = 8
# Defaults; run() and line_forecast use split_years() so a new paper moves both windows forward by itself.
VAL_YEARS = list(range(2017, 2022))
TEST_YEARS = list(range(2022, 2027))


def split_years(links, n=5):
    """Last n years with linked questions = test, the n before = validation (tuning)."""
    years = sorted({k['year'] for k in links})
    return years[-2 * n:-n], years[-n:]
BUDGETS = (0.05, 0.10, 0.25, 0.50)
MIX_GRID = [0, 0.25, 0.5, 1, 2, 4]


def load(lines_file='ncert_lines.jsonl', links_file='question_lines.jsonl', prefix=None):
    """Lines and question->line links. prefix ('phy' / 'che') keeps one subject of the Physics + Chemistry files."""
    lines = [l for l in map(json.loads, open(DP(lines_file))) if not prefix or l['chapter_id'].startswith(prefix)]
    for i, l in enumerate(lines):
        l['words'] = max(1, len(l['text'].split()))
        l['order'] = i
    by_id = {l['id']: l for l in lines}
    links = []
    rows = list(map(json.loads, open(DP(links_file))))
    # AI-chosen links for past questions the word linker left unlinked (scripts/data/ai_links.py)
    rows += ai_links(by_id, already={r['question_id'] for r in rows})
    for r in rows:
        l = by_id.get(r['line_id'])
        if l and r['question_id'][:4].isdigit():
            links.append({'year': int(r['question_id'][:4]), 'line': l['id'], 'chunk': l['chunk_id'], 'section': l['section_id']})
    return lines, links


def densities(lines, links, year, book=None):
    """Recency-weighted past-question density per line, paragraph, section (years < year only), plus the static
    book density (book_signal.py; 0 when not given) as a 4th value."""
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
        d[l['id']] = tuple(w[lvl][key] / words[lvl][key] for lvl, key in (('line', l['id']), ('chunk', l['chunk_id']), ('section', l['section_id']))) \
            + ((book or {}).get(l['id'], 0.0),)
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


def model_scores(d, a, b, c, g=0):
    """a*line + b*paragraph + c*section PYQ density + g*book density."""
    return {k: a * v[0] + b * v[1] + c * v[2] + g * v[3] for k, v in d.items()}


def tune_mix(lines, dens, targets, val_years=None):
    """Mix weights (line, paragraph, section) with the best mean coverage at 10% and 25% budgets on val_years."""
    val_years = val_years or VAL_YEARS
    best = None
    for a, b, c in itertools.product(MIX_GRID, repeat=3):
        if a == b == c == 0:
            continue
        s = sum(coverage(lines, model_scores(dens[y], a, b, c), targets[y], bud) for y in val_years for bud in (0.10, 0.25))
        if best is None or s > best[0] + 1e-9:
            best = (s, (a, b, c))
    return best[1]


BOOK_GRID = [0, 0.05, 0.1, 0.25, 0.5, 1, 2]


def tune_book(lines, dens, targets, mix, val_years=None):
    """Book weight g (added to a fixed PYQ mix) with the best mean coverage at 10% and 25% on val_years; 0 unless it
    strictly helps."""
    val_years = val_years or VAL_YEARS
    best = None
    for g in BOOK_GRID:
        s = sum(coverage(lines, model_scores(dens[y], *mix[:3], g), targets[y], bud) for y in val_years for bud in (0.10, 0.25))
        if best is None or s > best[0] + 1e-9:
            best = (s, g)
    return best[1]


PC = {'physics': 'phy', 'chemistry': 'che'}


def run(argv):
    subject = argv[argv.index('--subject') + 1] if '--subject' in argv else 'biology'
    lines, links = load() if subject == 'biology' else load('ncert_lines_pc.jsonl', 'question_lines_pc.jsonl', PC[subject])
    VAL, TEST = split_years(links)
    years = sorted({k['year'] for k in links})
    from book_signal import for_lines
    book = for_lines(lines)
    dens = {y: densities(lines, links, y, book) for y in VAL + TEST}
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
    for y in TEST:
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
    mix = tune_mix(lines, dens, targets, VAL)
    g = tune_book(lines, dens, targets, mix, VAL)
    models = {'section': (0, 0, 1), 'paragraph': (0, 1, 0), 'line': (1, 0, 0), 'mix': mix, 'mix+book': (*mix, g)}
    print(f'\n2) READING-LIST RACE (test years {TEST[0]}-{TEST[-1]}; mix weights line/paragraph/section = {mix}, chosen on {VAL[0]}-{VAL[-1]}; book weight {g})')
    out = []
    for y in TEST:
        for name, w in models.items():
            sc = model_scores(dens[y], *w)
            for bud in BUDGETS:
                out.append({'year': y, 'model': name, 'budget': bud, 'coverage': coverage(lines, sc, targets[y], bud)})
    print('   share of questions whose NCERT line was in the reading list (mean over test years; random = the budget)')
    print('   budget   ' + '  '.join(f'{m:>9s}' for m in models) + '     random')
    for bud in BUDGETS:
        vals = [sum(r['coverage'] for r in out if r['model'] == m and r['budget'] == bud) / len(TEST) for m in models]
        print(f'   {bud:>5.0%}    ' + '  '.join(f'{v:>9.0%}' for v in vals) + f'     {bud:>6.0%}')
    print('\n   per year at 25% budget:')
    for y in TEST:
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
