"""Trace every NEET question 2015-2026 (Physics, Chemistry, Biology) to its most likely official source.

For each question: best match (TF-IDF cosine, words 1-2 + characters 3-5, max of the two) in
  ncert_line     a sentence of the current NCERT text (best single line)
  ncert_passage  an NCERT passage (~140 words) — for questions that combine 2-3 lines
  exercise       NCERT end-of-chapter exercise / intext question / worked example
  exemplar       an NCERT Exemplar problem
  pyq            any question of an EARLIER year (1988 onwards, same subject)
Question text for NCERT / exemplar = stem + correct option; for pyq = stem + all options.
Writes trace.jsonl (one row per question with all scores and the best unit's text) for the year-by-year check.
"""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
import sys as _sys
_sys.path.insert(0, _ROOT + 'scripts/data')
from private_files import mtg_book  # noqa: E402
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import json, re, sys
from collections import defaultdict
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

P = _ROOT + 'data/processed/'
W = _ROOT + 'data/analysis/source_trace/'
L = lambda f: [json.loads(x) for x in open(f, encoding='utf-8') if x.strip()]  # noqa: E731
BOILER = re.compile(r"choose the correct answer from the options given below|given below are two statements|"
                    r"in the light of the above statements|match list-?i+ with list-?i+|one is labelled as assertion|"
                    r"the other is labelled as reason|choose the most appropriate answer|select the correct option|"
                    r"which of the following|is/are correct|statements?|correct|incorrect", re.I)


def norm(t):
    return re.sub(r'\s+', ' ', BOILER.sub(' ', t or '')).strip()


answers = json.load(open(P + 'keys/db_answers_snapshot.json'))
qs = []
for f, subj in (('biology_2007_2025.jsonl', 'biology'), ('physics_2007_2025.jsonl', None), ('chemistry_2007_2025.jsonl', None),
                ('physics_chemistry_examgoal.jsonl', None), ('biology_2026_questions.jsonl', 'biology')):
    for q in L(P + f):
        s = subj or q['subject']
        opts = q.get('options_en') or {}
        ans = q.get('answer') or answers.get(q['id'])
        qs.append({'id': q['id'], 'year': int(q['year']), 'subject': s, 'stem': q.get('stem_en') or '', 'options': opts,
                   'answer': ans, 'style': q.get('style'), 'q_no': q.get('q_no')})
book = []
for q in L(mtg_book()):  # official Biology PYQs 1988-2020 (MTG compilation of the papers)
    yrs = [y for y, _ in q.get('labels') or [] if isinstance(y, int)]
    if yrs:
        book.append({'id': f"book-{q['chapter_no']}-{q['q_no']}", 'year': min(yrs), 'subject': 'biology', 'stem': q['stem'],
                     'options': q.get('options') or {}, 'answer': q.get('key')})
tags = {}
for f in ('biology_tags.jsonl', 'biology_tags_2026.jsonl', 'pc_tags.jsonl'):
    for t in L(P + f):
        tags[t['id']] = (t['chapter_id'], t['concepts'][0][0] if t.get('concepts') else None)

lines = {'biology': L(P + 'ncert_lines.jsonl')}
pcl = L(P + 'ncert_lines_pc.jsonl')
lines['physics'] = [l for l in pcl if l['chapter_id'].startswith('phy')]
lines['chemistry'] = [l for l in pcl if l['chapter_id'].startswith('che')]
chunks = {'biology': L(P + 'ncert_chunks.jsonl')}
pcc = L(P + 'ncert_chunks_pc.jsonl')
chunks['physics'] = [c for c in pcc if c['chapter_id'].startswith('phy')]
chunks['chemistry'] = [c for c in pcc if c['chapter_id'].startswith('che')]
units = L(P + 'book_questions.jsonl')


def with_answer(q):
    a = q['options'].get(q['answer']) if q['answer'] else ''
    return norm(q['stem'] + ' ' + (a or ''))


def full(q):
    return norm(q['stem'] + ' ' + ' '.join(q['options'].values()))


class Index:
    def __init__(self, docs):
        self.w = TfidfVectorizer(stop_words='english', sublinear_tf=True, ngram_range=(1, 2), min_df=1)
        self.c = TfidfVectorizer(analyzer='char_wb', ngram_range=(3, 5), sublinear_tf=True, min_df=1)
        self.Xw = self.w.fit_transform(docs)
        self.Xc = self.c.fit_transform(docs)

    def sims(self, texts):
        return np.maximum((self.w.transform(texts) @ self.Xw.T).toarray(), (self.c.transform(texts) @ self.Xc.T).toarray() * 0.85)


out = []
for subj in ('biology', 'physics', 'chemistry'):
    target = [q for q in qs if q['subject'] == subj and q['year'] >= 2015]
    tq = [with_answer(q) for q in target]
    res = {q['id']: {'id': q['id'], 'year': q['year'], 'subject': subj, 'style': q['style'], 'q_no': q['q_no'],
                     'chapter': tags.get(q['id'], (None, None))[0], 'concept': tags.get(q['id'], (None, None))[1],
                     'text': (q['stem'][:400] + ' || ' + (q['options'].get(q['answer'], '') if q['answer'] else '?'))} for q in target}
    for name, docs, ids in (
        ('ncert_line', [l['text'] for l in lines[subj]], [l['id'] for l in lines[subj]]),
        ('ncert_passage', [c['content'] for c in chunks[subj]], [c['id'] for c in chunks[subj]]),
        ('exercise', [u['text'] for u in units if u['subject'] == subj and u['kind'] in ('exercise', 'intext', 'example')],
         [u['id'] for u in units if u['subject'] == subj and u['kind'] in ('exercise', 'intext', 'example')]),
        ('exemplar', [u['text'] for u in units if u['subject'] == subj and u['kind'] == 'exemplar'],
         [u['id'] for u in units if u['subject'] == subj and u['kind'] == 'exemplar']),
    ):
        idx = Index(docs)
        S = idx.sims(tq)
        for i, q in enumerate(target):
            j = int(S[i].argmax())
            res[q['id']][name] = round(float(S[i, j]), 3)
            res[q['id']][name + '_id'] = ids[j]
            res[q['id']][name + '_text'] = docs[j][:300]
    # earlier papers: same subject, any earlier year (different paper)
    pool = [q for q in qs + book if q['subject'] == subj]
    idx = Index([full(q) for q in pool])
    S = idx.sims([full(q) for q in target])
    years = np.array([q['year'] for q in pool])
    for i, q in enumerate(target):
        s = np.where(years < q['year'], S[i], -1)
        j = int(s.argmax())
        r = res[q['id']]
        r['pyq'], r['pyq_id'], r['pyq_year'] = round(float(s[j]), 3), pool[j]['id'], int(pool[j]['year'])
        r['pyq_text'] = (pool[j]['stem'][:300] + ' || ' + (pool[j]['options'].get(pool[j].get('answer') or '', '') or ''))
    out += res.values()

with open(W + 'trace.jsonl', 'w') as f:
    for r in out:
        f.write(json.dumps(r, ensure_ascii=False) + '\n')
print(len(out))
