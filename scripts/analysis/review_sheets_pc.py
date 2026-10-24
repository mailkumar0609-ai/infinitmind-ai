"""Short Physics/Chemistry review sheets: stem + answer; E/X/R only when close (E,X >= 0.33, R >= 0.38)."""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import json, re, os
W = _ROOT + 'data/analysis/source_trace/'
cand = {json.loads(l)['id']: json.loads(l) for l in open(W + 'cand.jsonl')}
tr = {json.loads(l)['id']: json.loads(l) for l in open(W + 'trace.jsonl')}
auto = json.load(open(W + 'auto.json'))
REMOVED_CONCEPT = {'phy11-ch14-doppler-effect', 'phy12-ch14-transistors'}
def short(k):
    q = k.rsplit('_q', 1)[1]
    return ('m' if '_main' in k else 'r') + q if k.startswith('2026') else 'q' + q
cl = lambda x, n: re.sub(r'\s+', ' ', x or '')[:n]
os.makedirs(W + 'pc', exist_ok=True)
sheets = {}
for k, t in tr.items():
    if t['subject'] == 'biology': continue
    c = cand[k]
    stem, ans = t['text'].split(' || ', 1)
    flag = ' REMOVED' if (t.get('concept') in REMOVED_CONCEPT) else ''
    s = f"#{short(k)} [{(t.get('chapter') or '-')[0:]}|{(t.get('concept') or '').split('-',2)[-1][:22]}]{flag} {t.get('style') or ''}\n{cl(stem, 260)} || {cl(ans, 60)}"
    if c['N'][1] >= 0.99 and c['N'][2] >= 0.4: s += f"\n N {cl(c['N'][4], 160)}"
    if c['E'][0] >= 0.33: s += f"\n E{c['E'][0]} {cl(c['E'][2], 170)}"
    if c['X'][0] >= 0.33: s += f"\n X{c['X'][0]} {cl(c['X'][2], 170)}"
    if c['R'][0] >= 0.38: s += f"\n R{c['R'][0]} {c['R'][1]} {cl(c['R'][2], 170)}"
    sheets.setdefault((t['year'], t['subject']), []).append((int(re.sub(r'\D', '', short(k))), short(k)[0], s))
for (y, sub), rows in sheets.items():
    rows.sort(key=lambda r: (r[1], r[0]))
    open(W + f'pc/{y}_{sub}.txt', 'w').write('\n'.join(r[2] for r in rows))
print(sum(os.path.getsize(W + 'pc/' + f) for f in os.listdir(W + 'pc')))
