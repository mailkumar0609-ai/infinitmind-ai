"""Map every tagged PYQ to the NCERT section (ncert_sections.jsonl) it most likely tests.

Score for each section in the question's chapter:
    cosine(TF-IDF of question, TF-IDF of section title x3 + text)  +  BETA * share of the question's
    main-concept keywords that occur in that section
Questions from removed chapters or removed concepts get no section (those sections are not in the books).

usage: python3 scripts/data/map_questions_to_sections.py <out.jsonl>
Reads (data/processed/): ncert_sections.jsonl, biology_2007_2025.jsonl, biology_2026_questions.jsonl,
the tag files, and the MTG book extract (kept out of the repo: private_files.py). Writes {id, year, chapter_id, concept_id, section_id, score}.
"""
import json, os, re, sys
from collections import defaultdict

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, '..', '..', 'data', 'processed')
sys.path.insert(0, HERE)
import tag_concepts as tc  # noqa: E402
from ncert_bio_concepts import REMOVED_CONCEPTS  # noqa: E402
from private_files import mtg_book  # noqa: E402

BETA = 0.15
KW = {cid: rx for cid, _ch, _s, rx in tc.CONCEPTS}
STOP_PHRASES = r'choose the correct answer from the options given below|in the light of the above statements|' \
               r'choose the most appropriate answer|given below are two statements|which of the following|' \
               r'statement i+|assertion a|reason r|is the correct explanation of a|both a and r|match list-?i+ with list-?i+|' \
               r'list-?i+|correct|incorrect|true|false|only'


def jl(name):
    return [json.loads(l) for l in open(os.path.join(P, name))]


def clean(t):
    return re.sub(STOP_PHRASES, ' ', t.lower())


def question_texts():
    """id -> (year, text, chapter_id, concept_id) for every tagged question we hold."""
    out = {}
    q = {r['id']: r for r in jl('biology_2007_2025.jsonl') + jl('biology_2026_questions.jsonl')}
    for t in jl('biology_tags.jsonl') + jl('biology_tags_2026.jsonl'):
        if t.get('duplicate_of'):
            continue
        r = q[t['id']]
        out[t['id']] = (r['year'], r['stem_en'] + ' ' + ' '.join(r['options_en'].values()), t['chapter_id'], t['concepts'][0][0])
    book = {(b['chapter_no'], b['q_no']): b for b in jl(str(mtg_book()))}
    for name in ('biology_tags_book_1988_2006.jsonl', 'biology_tags_book_extra_papers.jsonl'):
        for t in jl(name):
            m = re.match(r'book-c(\d+)-q(\d+)-', t['id'])
            b = book[(int(m.group(1)), int(m.group(2)))]
            out[t['id']] = (t['year'], b['stem'] + ' ' + ' '.join(b['options'].values()), t['chapter_id'], t['concepts'][0][0])
    return out


def main(out_path):
    sections = [s for s in jl('ncert_sections.jsonl') if s['words'] >= 30]
    by_ch = defaultdict(list)
    for s in sections:
        by_ch[s['chapter_id']].append(s)
    vec = TfidfVectorizer(stop_words='english', sublinear_tf=True, ngram_range=(1, 2), min_df=1, token_pattern=r'(?u)\b[a-zA-Z][a-zA-Z0-9\-]+\b')
    vec.fit([clean(s['title'] * 3 + ' ' + s['text']) for s in sections])
    S = {s['id']: vec.transform([clean((s['title'] + ' ') * 3 + s['text'])]) for s in sections}
    kw_hit = {}  # (concept, section) -> share of the concept's keyword matches that fall in this section
    for ch, secs in by_ch.items():
        for cid in {c for c in KW if c.startswith(ch + '-')}:
            counts = np.array([len(KW[cid].findall(s['text'])) for s in secs], float)
            for s, c in zip(secs, counts):
                kw_hit[(cid, s['id'])] = c / counts.sum() if counts.sum() else 0.0
    rows = []
    for qid, (year, text, ch, cid) in question_texts().items():
        secs = by_ch.get(ch)
        if not secs or cid in REMOVED_CONCEPTS:
            rows.append({'id': qid, 'year': year, 'chapter_id': ch, 'concept_id': cid, 'section_id': None, 'score': 0})
            continue
        qv = vec.transform([clean(text)])
        best = max(((float((qv @ S[s['id']].T).toarray()[0, 0]) + BETA * kw_hit.get((cid, s['id']), 0), s['id']) for s in secs))
        rows.append({'id': qid, 'year': year, 'chapter_id': ch, 'concept_id': cid, 'section_id': best[1], 'score': round(best[0], 3)})
    with open(out_path, 'w') as f:
        for r in rows:
            f.write(json.dumps(r) + '\n')
    mapped = sum(1 for r in rows if r['section_id'])
    print('questions', len(rows), 'mapped', mapped, 'sections used', len({r['section_id'] for r in rows if r['section_id']}), 'of', len(sections))


if __name__ == '__main__':
    main(sys.argv[1])
