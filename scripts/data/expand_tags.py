"""Expand hand-reviewed short tag codes into tag_overrides.json.

data/processed/tags/YEAR.txt has one line per question: '<q_no> <code>[,<code>]', where a code is
'<class>.<chapter>.<concept-prefix>' (e.g. 11.02.fung -> bio11-ch02-fungi; 11.x12.nitro -> bio11-x12-nitrogen-metabolism).
The first code is the main concept (weight 1.0), the rest are secondary (0.5).
usage: python3 scripts/data/expand_tags.py
"""
import json, re, sys, glob, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from ncert_bio_concepts import CHAPTERS

full = []
for ch, *_r, cons in CHAPTERS:
    for slug, *_ in cons:
        full.append(f'{ch}-{slug}')


def resolve(code):
    m = re.fullmatch(r'(\d\d)\.(x?\d\d)\.([\w-]+)', code.strip())
    if not m:
        raise ValueError(code)
    ch = f"bio{m.group(1)}-{'ch' if not m.group(2).startswith('x') else ''}{m.group(2)}"
    parts = m.group(3).split('-')
    def ok(c):
        if not c.startswith(ch + '-'):
            return False
        cp = c[len(ch) + 1:].split('-')
        return len(cp) >= len(parts) and all(cp[i].startswith(p) for i, p in enumerate(parts))
    cands = [c for c in full if ok(c)]
    exact = [c for c in cands if c.endswith('-' + m.group(3))]
    if len(cands) > 1 and len(exact) == 1:
        cands = exact
    if len(cands) != 1:
        raise ValueError(f'{code} -> {cands}')
    return cands[0]


ids = {}
for l in open(os.path.join(ROOT, 'data/processed/biology_2007_2025.jsonl')):
    r = json.loads(l)
    ids[(r['year'], r['q_no'])] = r['id']
out, errs = {}, []
for f in sorted(glob.glob(os.path.join(ROOT, 'data/processed/tags/*.txt'))):
    y = int(os.path.basename(f)[:4])
    for line in open(f):
        line = line.strip()
        if not line:
            continue
        q, codes = line.split(None, 1)
        try:
            qid = ids[(y, int(q))]
            out[qid] = [resolve(c) for c in codes.split(',')]
        except Exception as e:
            errs.append(f'{y} {line}: {e}')
json.dump(out, open(os.path.join(ROOT, 'data/processed/tag_overrides.json'), 'w'), indent=0)
done = {}
for (y, q), i in ids.items():
    done.setdefault(y, [0, 0])
    done[y][1] += 1
    done[y][0] += i in out
print('tagged', len(out), {y: v for y, v in sorted(done.items()) if v[0]})
print('\n'.join(errs) or 'no errors')
