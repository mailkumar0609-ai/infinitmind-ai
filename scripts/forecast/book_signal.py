"""Book signal for the line ranking: how many NCERT exercise / example / Exemplar problems sit in each NCERT paragraph.

Why: the 2015-2026 source trace (docs/SETTER_PATTERNS.md) found that NEET often takes a question almost unchanged from
an NCERT exercise, worked example or NCERT Exemplar problem (about 1 in 4 Physics questions, 1 in 4 Chemistry,
1 in 3 Biology touch one). Paragraphs that the books chose to set problems on are therefore likelier to be examined.
The signal is static (the books do not change with the exam year), so using it in a backtest does not peek.

Each book problem is matched to its closest NCERT line (TF-IDF, words 1-2 grams); matches below BOOK_MATCH are
dropped. A line's book density = matched problems in its paragraph / words in that paragraph.

Input: data/processed/book_questions.jsonl {id, subject, kind: example|exercise|intext|exemplar, book, text}
(built offline from the NCERT and NCERT Exemplar PDFs by scripts/analysis/book_questions.py).
"""
import json
import os
import re
from collections import Counter

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
BOOK_FILE = os.path.join(ROOT, 'data', 'processed', 'book_questions.jsonl')
BOOK_MATCH = 0.25
SUBJECT_OF = {'bio': 'biology', 'phy': 'physics', 'che': 'chemistry'}


def load_book_questions(subject, path=BOOK_FILE):
    if not os.path.exists(path):
        return []
    return [u for u in map(json.loads, open(path, encoding='utf-8')) if u['subject'] == subject]


def _clean(s):
    return re.sub(r'\b(a|b|c|d|i|ii|iii|iv)\b|[()]', ' ', s.lower())


def book_density(lines, units, threshold=BOOK_MATCH):
    """{line_id: book problems matched into the line's paragraph / words in that paragraph}. Empty units -> all 0."""
    if not units or not lines:
        return {l['id']: 0.0 for l in lines}
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import linear_kernel

    X = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words='english').fit_transform(
        [_clean(l['text']) for l in lines] + [_clean(u['text']) for u in units])
    hits = Counter()
    L, U = X[:len(lines)], X[len(lines):]
    for start in range(0, U.shape[0], 500):  # chunks keep memory small
        sim = linear_kernel(U[start:start + 500], L)
        best = sim.argmax(1)
        for i, j in enumerate(best):
            if sim[i, j] >= threshold:
                hits[lines[int(j)]['chunk_id']] += 1
    words = Counter()
    for l in lines:
        words[l['chunk_id']] += max(1, len(l['text'].split()))
    return {l['id']: hits[l['chunk_id']] / words[l['chunk_id']] for l in lines}


def for_lines(lines):
    """Book density for one subject's lines (subject read from the chapter id prefix)."""
    subject = SUBJECT_OF.get(lines[0]['chapter_id'][:3]) if lines else None
    return book_density(lines, load_book_questions(subject)) if subject else {}
