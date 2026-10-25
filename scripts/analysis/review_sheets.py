"""Review sheets: one per year and subject, each question with its best official-source candidates.
  N  best NCERT window (line ±1), chosen among the top-40 lines by TF-IDF, re-ranked by how many of the
     stem's and the answer's content words the window contains
  E  best NCERT exercise / intext / worked example     X  best NCERT Exemplar problem
  R  best earlier-year PYQ (content words only; list scaffolding removed)
usage: python3 review.py   -> review/<year>_<subject>.txt and cand.jsonl"""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
import sys as _sys
_sys.path.insert(0, _ROOT + 'scripts/data')
from private_files import mtg_book  # noqa: E402
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import json, re, os
from collections import defaultdict
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer, ENGLISH_STOP_WORDS

P = _ROOT + 'data/processed/'
W = _ROOT + 'data/analysis/source_trace/'
L = lambda f: [json.loads(x) for x in open(f, encoding='utf-8') if x.strip()]  # noqa: E731
SCAFF = re.compile(r"match (the )?(list|column)[- ]?i+ (with|and) (list|column)[- ]?i+|list[- ]?i+|column[- ]?i+|"
                   r"choose the (correct|most appropriate) (answer|option)( from the options given below)?|"
                   r"given below are two statements|one is labelled as assertion \(a\) and the other is labelled as reason \(r\)|"
                   r"in the light of the above statements|assertion|reason|statement[- ]?(i+|[a-e])|"
                   r"which (one )?of the following( statements?)?( is| are)?|select the (correct|incorrect)( option| statement)?|"
                   r"\((?:[a-e]|i{1,3}|iv|v)\)|\b[A-E]\.|\b(?:I{1,3}|IV|V)\.", re.I)
STOP = ENGLISH_STOP_WORDS | {'following', 'correct', 'incorrect', 'statement', 'statements', 'given', 'options', 'option',
                             'choose', 'answer', 'true', 'false', 'select', 'list', 'column', 'match', 'respectively', 'below'}


def norm(t):
    return re.sub(r'\s+', ' ', SCAFF.sub(' ', t or '')).strip()


def words(t):
    return {w for w in re.findall(r'[a-z][a-z0-9\-]{2,}', (t or '').lower()) if w not in STOP}


tr = {r['id']: r for r in L(W + 'trace.jsonl')}
answers = json.load(open(P + 'keys/db_answers_snapshot.json'))
qs = {}
for f, subj in (('biology_2007_2025.jsonl', 'biology'), ('physics_2007_2025.jsonl', None), ('chemistry_2007_2025.jsonl', None),
                ('physics_chemistry_examgoal.jsonl', None), ('biology_2026_questions.jsonl', 'biology')):
    for q in L(P + f):
        qs[q['id']] = {'id': q['id'], 'year': int(q['year']), 'subject': subj or q['subject'], 'stem': q.get('stem_en') or '',
                       'options': q.get('options_en') or {}, 'answer': q.get('answer') or answers.get(q['id'])}
book = []
for q in L(mtg_book()):
    yrs = [y for y, _ in q.get('labels') or [] if isinstance(y, int)]
    if yrs:
        book.append({'id': f"book{min(yrs)}", 'year': min(yrs), 'subject': 'biology', 'stem': q['stem'],
                     'options': q.get('options') or {}, 'answer': q.get('key')})

lines = {'biology': L(P + 'ncert_lines.jsonl')}
pcl = L(P + 'ncert_lines_pc.jsonl')
lines['physics'] = [l for l in pcl if l['chapter_id'].startswith('phy')]
lines['chemistry'] = [l for l in pcl if l['chapter_id'].startswith('che')]
units = L(P + 'book_questions.jsonl')


def ans(q):
    return (q['options'].get(q['answer']) or '') if q['answer'] else ''


def vec(docs):
    v = TfidfVectorizer(stop_words=list(STOP), sublinear_tf=True, ngram_range=(1, 2), min_df=1)
    return v, v.fit_transform(docs)


cand = {}
for subj in ('biology', 'physics', 'chemistry'):
    target = [qs[i] for i in tr if tr[i]['subject'] == subj]
    # NCERT windows
    ls = lines[subj]
    by_chunk = defaultdict(list)
    for k, l in enumerate(ls):
        by_chunk[l['chunk_id']].append(k)
    def window(k):
        ch = by_chunk[ls[k]['chunk_id']]
        p = ch.index(k)
        return [ch[j] for j in range(max(0, p - 1), min(len(ch), p + 2))]
    v, X = vec([l['text'] for l in ls])
    Q = v.transform([norm(q['stem'] + ' ' + ans(q)) for q in target])
    S = (Q @ X.T).toarray()
    for i, q in enumerate(target):
        sw, aw = words(norm(q['stem'])), words(ans(q))
        best = None
        for k in np.argsort(-S[i])[:40]:
            win = window(int(k))
            text = ' '.join(ls[j]['text'] for j in win)
            ww = words(text)
            a = len(aw & ww) / len(aw) if aw else 0.0
            s = len(sw & ww) / len(sw) if sw else 0.0
            sc = 0.5 * a + 0.5 * s + 0.3 * S[i, k]
            if best is None or sc > best[0]:
                best = (sc, a, s, ls[int(k)]['id'], text)
        cand[q['id']] = {'N': best}
    # exercises / exemplar
    for kind, kinds in (('E', ('exercise', 'intext', 'example')), ('X', ('exemplar',))):
        us = [u for u in units if u['subject'] == subj and u['kind'] in kinds]
        v, X = vec([norm(u['text']) for u in us])
        S = (v.transform([norm(q['stem'] + ' ' + ans(q)) for q in target]) @ X.T).toarray()
        uw = [words(u['text']) for u in us]
        for i, q in enumerate(target):
            aw = words(ans(q))
            best = None
            for j in np.argsort(-S[i])[:15]:
                a = len(aw & uw[j]) / len(aw) if aw else 0.0
                sc = S[i, j] + 0.15 * a
                if best is None or sc > best[0]:
                    best = (sc, int(j), a)
            _, j, a = best
            cand[q['id']][kind] = (round(float(S[i, j]), 2), us[j]['id'], us[j]['text'][:260], round(a, 2))
    # earlier PYQs
    pool = [q for q in list(qs.values()) + book if q['subject'] == subj]
    v, X = vec([norm(q['stem'] + ' ' + ans(q)) for q in pool])
    S = (v.transform([norm(q['stem'] + ' ' + ans(q)) for q in target]) @ X.T).toarray()
    yrs = np.array([p['year'] for p in pool])
    for i, q in enumerate(target):
        s = np.where(yrs < q['year'], S[i], -1)
        j = int(s.argmax())
        cand[q['id']]['R'] = (round(float(s[j]), 2), int(pool[j]['year']), (pool[j]['stem'][:200] + ' || ' + ans(pool[j])[:80]), pool[j]['id'])

REMOVED = set()
for f in ('curriculum_pc.json',):
    REMOVED |= {c['id'] for c in json.load(open(P + f))['chapters'] if not c['in_current_syllabus']}


def auto(k, c):
    t = tr[k]
    ch = t.get('chapter') or ''
    sc, a, s, lid, text = c['N']
    if c['R'][0] >= 0.5:
        return 'R'
    if c['X'][0] >= 0.4 and c['X'][3] >= 0.99:
        return 'X'
    if c['E'][0] >= 0.4 and c['E'][3] >= 0.99:
        return 'E'
    if a >= 0.99 and s >= 0.3 or a >= 0.7 and s >= 0.5:
        return 'T' if re.search(r'\b(Table|TABLE|Figure)\b', text) else 'N'
    if '-x' in ch or ch in REMOVED:
        return 'D'
    return '?'


os.makedirs(W + 'review', exist_ok=True)
with open(W + 'cand.jsonl', 'w') as f:
    for k, c in cand.items():
        f.write(json.dumps({'id': k, **{x: list(y) if isinstance(y, tuple) else y for x, y in c.items()}}, ensure_ascii=False) + '\n')
sheets = defaultdict(list)


def short(k):
    q = k.rsplit('_q', 1)[1]
    return ('m' if '_main' in k else 'r') + q if k.startswith('2026') else 'q' + q


for k, c in cand.items():
    q, t = qs[k], tr[k]
    sc, a, s, lid, text = c['N']
    stem = re.sub(r'\s+', ' ', q['stem'])[:330]
    cl = lambda x, n: re.sub(r'\s+', ' ', x)[:n]  # noqa: E731
    sheets[(q['year'], q['subject'])].append((int(re.sub(r'\D', '', short(k))), k,
        f"#{short(k)} [{(t.get('chapter') or '-').replace('bio', '').replace('phy', 'p').replace('che', 'c')}] {(t.get('style') or '')[:6]} {auto(k, c)}\n"
        f"{stem} || {cl(ans(q), 90)}\n"
        f" N{a:.1f}/{s:.1f} {cl(text, 230)}\n"
        f" E{c['E'][0]}/{c['E'][3]} {cl(c['E'][2], 130)}\n X{c['X'][0]}/{c['X'][3]} {cl(c['X'][2], 150)}\n"
        f" R{c['R'][0]} {c['R'][1]} {cl(c['R'][2], 170)}"))
json.dump({k: auto(k, c) for k, c in cand.items()}, open(W + 'auto.json', 'w'))
for (y, s), rows in sheets.items():
    rows.sort(key=lambda r: (r[1][:20], r[0]))
    open(W + f'review/{y}_{s}.txt', 'w').write('\n'.join(r[2] for r in rows))
print({f'{y}_{s}': len(r) for (y, s), r in sorted(sheets.items())})
