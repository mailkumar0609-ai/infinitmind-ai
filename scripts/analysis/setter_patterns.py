"""Setter patterns 2015-2026 from labels.json + trace.jsonl + cand.jsonl -> patterns.json and printed tables."""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import json, collections as C, re
W = _ROOT + 'data/analysis/source_trace/'
tr = {json.loads(l)['id']: json.loads(l) for l in open(W + 'trace.jsonl')}
cand = {json.loads(l)['id']: json.loads(l) for l in open(W + 'cand.jsonl')}
lab = json.load(open(W + 'labels.json'))
SUBS = ['physics', 'chemistry', 'biology']
YEARS = sorted({t['year'] for t in tr.values()})
out = {}
def pct(n, d): return round(100 * n / d) if d else 0

# 1. source mix per subject x year
mix = {}
for s in SUBS:
    for y in YEARS:
        ks = [k for k, t in tr.items() if t['subject'] == s and t['year'] == y]
        c = C.Counter(lab[k]['src'] for k in ks)
        f = C.Counter(a for k in ks for a in lab[k]['also'])
        ncert_any = sum(1 for k in ks if lab[k]['src'] in 'NTCEX' or (lab[k]['src'] == 'R'))
        mix[(s, y)] = dict(n=len(ks), **{x: pct(c[x], len(ks)) for x in 'NTCEXRDO'},
                           r=pct(f['r'], len(ks)), x=pct(f['x'], len(ks)), e=pct(f['e'], len(ks)),
                           pyq_any=pct(sum(1 for k in ks if lab[k]['src'] == 'R' or 'r' in lab[k]['also']), len(ks)),
                           book_qs=pct(sum(1 for k in ks if lab[k]['src'] in 'EX' or {'x', 'e'} & set(lab[k]['also'])), len(ks)))
out['mix'] = {f'{s}_{y}': v for (s, y), v in mix.items()}
print('SOURCE MIX (% of questions)')
for s in SUBS:
    print(f'\n{s:9} n   N  T  C  E  X  R  D  O | +r +x +e | anyPYQ anyBookQ')
    for y in YEARS:
        m = mix[(s, y)]
        print(f'{y:9} {m["n"]:3} ' + ' '.join(f'{m[x]:2}' for x in 'NTCEXRDO') + f' | {m["r"]:2} {m["x"]:2} {m["e"]:2} | {m["pyq_any"]:3}   {m["book_qs"]:3}')

# 2. framing styles per year (all subjects)
print('\nFRAMING (% per year, all subjects)')
styles = ['direct', 'numerical', 'statement-based', 'match-the-column', 'assertion-reason', 'multi-statement', 'sequence', 'diagram']
def norm_text(k):
    q = tr[k]['text'].split(' || ')[0]
    if re.search(r'match\s*(the\s*)?list|list[- ]?i\b.*list[- ]?ii|column\s*i', q, re.I): return 'match-the-column'
    if re.search(r'assertion', q, re.I): return 'assertion-reason'
    if re.search(r'statement[- ]?(i|1|l)\b|two statements', q, re.I): return 'statement-based'
    if re.search(r'arrange|correct sequence|correct order|sequence of', q, re.I): return 'sequence'
    if len(re.findall(r'(?:^|\s)(?:[A-E]|\([a-e]\))[.)]?\s', q)) >= 3: return 'multi-statement'
    if re.search(r'\[figure|figure|graph|shown|diagram|circuit|plot', q, re.I): return 'diagram'
    if re.search(r'\d', q) and re.search(r'calculate|find|value|how (many|much)|what (is|will)|equal to|nearly|approximately|is :|is$', q, re.I) and re.search(r'\d', tr[k]['text'].split(' || ')[1][:20]): return 'numerical'
    return 'direct'
norm = None
sty = {}
for s in SUBS + ['all']:
    for y in YEARS:
        ks = [k for k, t in tr.items() if t['year'] == y and (s == 'all' or t['subject'] == s)]
        c = C.Counter(norm_text(k) for k in ks)
        sty[(s, y)] = {x: pct(c[x], len(ks)) for x in styles}
for s in ['all', 'biology', 'chemistry', 'physics']:
    print(f'\n{s:9} ' + ' '.join(f'{x[:6]:>6}' for x in styles))
    for y in YEARS: print(f'{y:9} ' + ' '.join(f'{sty[(s, y)][x]:6}' for x in styles))
out['style'] = {f'{s}_{y}': v for (s, y), v in sty.items()}
# negation
neg = re.compile(r'\b(not|incorrect|NOT|INCORRECT|wrong|false|except)\b')
print('\nNEGATIVE STEMS (% "not/incorrect/except")')
for y in YEARS:
    ks = [k for k, t in tr.items() if t['year'] == y]
    print(y, pct(sum(1 for k in ks if neg.search(tr[k]['text'].split(' || ')[0])), len(ks)))

# 3. repeat lag for R and +r
print('\nREPEAT LAG (years between the question and the earlier PYQ it repeats; R labels)')
lags = C.defaultdict(list)
for k, l in lab.items():
    if l['src'] == 'R' or 'r' in l['also']:
        ry = cand[k]['R'][1]
        if isinstance(ry, int) and ry < tr[k]['year']:
            lags[(tr[k]['subject'], l['src'] == 'R')].append(tr[k]['year'] - ry)
bins = [(1, 1), (2, 2), (3, 5), (6, 10), (11, 20), (21, 40)]
for s in SUBS:
    for exact in (True, False):
        L = lags[(s, exact)]
        if not L: continue
        print(f'{s:9} {"R " if exact else "+r"} n={len(L):3} ' + ' '.join(f'{a}-{b}y:{pct(sum(a <= x <= b for x in L), len(L)):2}%' for a, b in bins) + f' median={sorted(L)[len(L)//2]}')
out['lags'] = {f'{s}_{"R" if e else "r"}': v for (s, e), v in lags.items()}

# 4. chapter stability: share per chapter per year, correlation year->next
def chap(k): return re.sub(r'-x(\d+)', r'-ch\1', tr[k]['chapter'] or '-')
print('\nCHAPTER STABILITY (Pearson r of chapter shares between consecutive years) and new/absent chapters')
import statistics as st
stab = {}
for s in SUBS:
    share = {}
    for y in YEARS:
        ks = [k for k, t in tr.items() if t['subject'] == s and t['year'] == y]
        c = C.Counter(chap(k) for k in ks); share[y] = {ch: v / len(ks) for ch, v in c.items()}
    chs = sorted({ch for y in YEARS for ch in share[y]})
    row = []
    for a, b in zip(YEARS, YEARS[1:]):
        xa = [share[a].get(ch, 0) for ch in chs]; xb = [share[b].get(ch, 0) for ch in chs]
        row.append(round(st.correlation(xa, xb), 2))
    # mean share across years vs predicted next year (mean of all prior years)
    prior = []
    for i, y in enumerate(YEARS[3:], 3):
        m = [st.mean(share[z].get(ch, 0) for z in YEARS[:i]) for ch in chs]
        prior.append(round(st.correlation(m, [share[y].get(ch, 0) for ch in chs]), 2))
    stab[s] = dict(consecutive=row, prior_mean=prior)
    print(f'{s:9} consecutive {row}\n{"":9} all-prior-mean→year (from 2018) {prior}')
out['chapter_stability'] = stab

# 5. NCERT line reuse: N/T labelled questions whose matched NCERT line (score>=.5) was hit by an earlier year's question
print('\nNCERT LINE / PASSAGE REUSE (share of N/T questions whose best line was already tested in an earlier year since 2015)')
seen_line, seen_pass = C.defaultdict(set), C.defaultdict(set)
reuse = {}
for y in YEARS:
    for s in SUBS:
        ks = [k for k, t in tr.items() if t['subject'] == s and t['year'] == y and lab[k]['src'] in 'NT' and t['ncert_line'] >= 0.5]
        if not ks: continue
        hit_l = sum(1 for k in ks if any(tr[k]['ncert_line_id'] in seen_line[z] for z in YEARS if z < y))
        hit_p = sum(1 for k in ks if any(tr[k]['ncert_passage_id'] in seen_pass[z] for z in YEARS if z < y))
        reuse[(s, y)] = (len(ks), pct(hit_l, len(ks)), pct(hit_p, len(ks)))
    for k, t in tr.items():
        if t['year'] == y and t['ncert_line'] >= 0.5:
            seen_line[y].add(t['ncert_line_id']); seen_pass[y].add(t['ncert_passage_id'])
for s in SUBS:
    print(s, ' '.join(f'{y}:{reuse[(s, y)][1]}/{reuse[(s, y)][2]}' for y in YEARS if (s, y) in reuse), '(line%/passage%)')
out['line_reuse'] = {f'{s}_{y}': v for (s, y), v in reuse.items()}
json.dump(out, open(W + 'patterns.json', 'w'), indent=1)
