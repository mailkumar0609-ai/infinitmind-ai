"""First-pass concept tagger for Biology PYQs (keyword scores from ncert_bio_concepts.py).

usage: python3 scripts/data/tag_concepts.py questions.jsonl overrides.json out.jsonl
Writes one line per question: {id, subject, chapter_id, concepts: [[concept_id, weight], ...], score, source}
`overrides.json` ({question_id: [concept_id, ...]}) holds the manual review decisions and always wins.
"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from ncert_bio_concepts import CHAPTERS

CONCEPTS = []
for ch_id, subj, cls, no, name, cur, cons in CHAPTERS:
    for slug, cname, kw in cons:
        CONCEPTS.append((f'{ch_id}-{slug}', ch_id, subj, re.compile(kw, re.I)))
CH_SUBJ = {c[0]: c[1] for c in CHAPTERS}


def score(text, subject):
    out = []
    for cid, ch, subj, rx in CONCEPTS:
        hits = rx.findall(text)
        if not hits:
            continue
        uniq = len({(h if isinstance(h, str) else h[0]).lower() for h in hits})
        s = uniq + 0.5 * (len(hits) - uniq)
        if subj == subject:
            s += 0.3
        out.append((s, cid, ch))
    out.sort(reverse=True)
    return out


def tag(rec, overrides):
    if rec['id'] in overrides:
        cids = overrides[rec['id']]
        ch = cids[0].rsplit('-', 1)[0]
        ch = next(c for c in CH_SUBJ if cids[0].startswith(c + '-'))
        return {'chapter_id': ch, 'concepts': [[c, 1.0 if i == 0 else 0.5] for i, c in enumerate(cids)], 'score': None, 'source': 'review'}
    text = rec['stem_en'] + ' ' + ' '.join(rec['options_en'].values())
    sc = score(text, rec['subject'])
    if not sc:
        return {'chapter_id': None, 'concepts': [], 'score': 0, 'source': 'auto'}
    top = sc[0]
    concepts = [[top[1], 1.0]]
    for s, cid, ch in sc[1:3]:
        if s >= top[0] * 0.6 and s >= 1.3:
            concepts.append([cid, 0.5])
    return {'chapter_id': top[2], 'concepts': concepts, 'score': round(top[0], 2), 'source': 'auto',
            'runner_up': sc[1][1] if len(sc) > 1 else None}


if __name__ == '__main__':
    src, ov, out = sys.argv[1:4]
    overrides = json.load(open(ov)) if os.path.exists(ov) else {}
    with open(out, 'w') as f:
        for line in open(src, encoding='utf-8'):
            r = json.loads(line)
            t = tag(r, overrides)
            f.write(json.dumps({'id': r['id'], 'subject': r['subject'], **t}, ensure_ascii=False) + '\n')
