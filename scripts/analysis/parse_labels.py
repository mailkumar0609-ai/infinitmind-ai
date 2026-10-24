"""labels/<year>_<subject>.txt ('q100 N+x; q101 R; ...') -> labels.json {question_id: {'src': 'N', 'also': ['x']}}"""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import glob, json, os, re
W = _ROOT + 'data/analysis/source_trace/'
ids = [json.loads(l)['id'] for l in open(W + 'trace.jsonl')]
def short(k):
    q = k.rsplit('_q', 1)[1]
    return ('m' if '_main' in k else 'r') + q if k.startswith('2026') else 'q' + q
by = {}
subj = {json.loads(l)['id']: json.loads(l)['subject'] for l in open(W + 'trace.jsonl')}
for k in ids:
    by[(k[:4], subj[k], short(k))] = k
out, missing = {}, []
for f in sorted(glob.glob(W + 'labels/*.txt')):
    y, s = os.path.basename(f)[:-4].split('_')
    seen = set()
    for item in re.split(r'[;\n]', open(f).read()):
        item = item.strip()
        if not item: continue
        code, lab = item.split()
        k = by.get((y, s, code))
        if not k: raise SystemExit(f'{f}: unknown {code}')
        parts = lab.split('+')
        assert parts[0] in 'NTCEXRDO', item
        out[k] = {'src': parts[0], 'also': parts[1:]}
        seen.add(k)
    want = {k for k in ids if k[:4] == y and subj[k] == s}
    if want - seen: missing.append((f, sorted(short(k) for k in want - seen)))
json.dump(out, open(W + 'labels.json', 'w'), indent=0)
print(len(out), 'labelled;', 'missing:', missing)
