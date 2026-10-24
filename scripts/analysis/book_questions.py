"""Build source corpora for tracing: NCERT examples/exercises (textbooks) and NCERT Exemplar problems, all subjects.
Output: data/processed/book_questions.jsonl  {id, subject, kind: example|exercise|exemplar, book, text}"""
import os as _os
_ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(__file__), '..', '..')) + '/'
_NCERT = _os.environ.get('NCERT_DIR', '/home/claude/ncert')
import json, re, glob, os, sys
import pymupdf

OUT = _ROOT + 'data/processed/book_questions.jsonl'
NUM = re.compile(r'^\s*(?:Q\.?\s*)?(\d{1,2}\.\d{1,3}|\d{1,3}\.)\s*(.*)$')

def pdf_text(p):
    out = []
    for line in '\n'.join(pg.get_text() for pg in pymupdf.open(p)).split('\n'):
        if not out or line.strip() != out[-1].strip():  # overlaid headings repeat a line several times
            out.append(line)
    return '\n'.join(out)

def clean(t):
    t = re.sub(r'\b20\d\d-\d\d\b', ' ', t)          # reprint year
    t = re.sub(r'Reprint\s+\d{4}-\d{2}', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()

def split_numbered(text, min_words=6):
    units, cur = [], []
    for line in text.split('\n'):
        m = NUM.match(line)
        if m and (not cur or len(' '.join(cur).split()) >= 4):
            if cur: units.append(clean(' '.join(cur)))
            cur = [m.group(2)]
        else:
            cur.append(line)
    if cur: units.append(clean(' '.join(cur)))
    return [u for u in units if len(u.split()) >= min_words]

def examples(text):
    parts = re.split(r'\n\s*(?:Example|EXAMPLE)\s+\d+\.\d+', text)
    out = []
    for p in parts[1:]:
        p = re.split(r'\n\s*(?:Solution|SOLUTION|Answer|Ans\.)', p, maxsplit=1)  # keep question + solution separately
        q = clean(p[0])[:1500]
        sol = clean(p[1])[:1500] if len(p) > 1 else ''
        if len(q.split()) >= 5: out.append(q + ' || ' + sol)
    return out

def tail_after(text, rx):
    m = list(re.finditer(rx, text))
    return text[m[-1].end():] if m else ''

units = []
def add(subject, kind, book, texts):
    for i, t in enumerate(texts):
        units.append({'id': f'{book}-{kind}-{i+1}', 'subject': subject, 'kind': kind, 'book': book, 'text': t})

# textbooks: Physics / Chemistry PDFs
for p in sorted(glob.glob(_NCERT + '/pc/*.pdf')):
    b = os.path.basename(p)[:-4]
    subj = 'physics' if 'ph' in b[:4] else 'chemistry'
    t = pdf_text(p)
    add(subj, 'example', b, examples(t))
    ex = tail_after(t, r'\n\s*(?:EXERCISES?|Exercises)\s*\n')
    ex = re.split(r'\n\s*Answers to Some', ex)[0]
    add(subj, 'exercise', b, split_numbered(ex))
    intext = [m.group(1) for m in re.finditer(r'Intext Questions?\s*\n(.{0,2500}?)(?=\n\s*(?:Example|\d+\.\d+\s+[A-Z])|$)', t, re.S)]
    add(subj, 'intext', b, [u for x in intext for u in split_numbered(x)])
# Biology textbook text files (k01-k19 = Class 11, l01-l13 = Class 12)
for p in sorted(glob.glob(_NCERT + '/[kl][0-9][0-9].txt')):
    b = 'bio' + os.path.basename(p)[:-4]
    t = open(p, encoding='utf-8', errors='ignore').read()
    ex = tail_after(t, r'\n\s*EXERCISES\s*\n')
    add('biology', 'exercise', b, split_numbered(ex, 4))
# Exemplar
for p in sorted(glob.glob(_NCERT + '/exemplar/*.pdf')):
    b = os.path.basename(p)[:-4]
    subj = 'physics' if b[4] == '3' or b.startswith('leep1') else 'chemistry'
    add(subj, 'exemplar', b, split_numbered(pdf_text(p)))
for p in sorted(glob.glob(_ROOT + 'data/raw/exemplar/*.pdf')):
    b = os.path.basename(p)[:-4]
    add('biology', 'exemplar', b, split_numbered(pdf_text(p)))

with open(OUT, 'w') as f:
    for u in units: f.write(json.dumps(u, ensure_ascii=False) + '\n')
from collections import Counter
print(Counter((u['subject'], u['kind']) for u in units))
