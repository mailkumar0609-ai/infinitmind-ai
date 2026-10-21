"""Normalize parsed questions into the project's JSONL format (docs/DATA_FORMAT.md)."""
import json, re, sys

recs = json.load(open('/home/claude/pyq/parsed.json'))
import importlib.util
_spec = importlib.util.spec_from_file_location('parse', '/home/claude/pyqtools/parse.py'); _p = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_p)
have = {(r['year'], r['q_no']) for r in recs}
for a in json.load(open('/home/claude/pyqtools/added.json')):
    if (a['year'], a['q_no']) in have:
        recs = [r for r in recs if (r['year'], r['q_no']) != (a['year'], a['q_no'])]
    exam, paper, code, *_rest, note = _p.CFG[a['year']]
    recs.append(dict(a, exam=exam, paper=paper, set_code=code, answer_source=note))
recs.sort(key=lambda r: (r['year'], r['q_no']))
MANUAL = json.load(open('/home/claude/pyqtools/manual.json')) if len(sys.argv) < 2 else {}
AUDIT = json.load(open('/home/claude/pyqtools/audit.json'))

SOL = re.compile(r'\s*(\bSol\s*[\.:]|\bSolution\s*:|Students may find|\bHint\s*:).*$', re.S)
PAGE = re.compile(r'\s*(l?legeBag\.in.*|ear question Paper.*|MyColleg.*|The Best Place for Fre.*|CBSE-PMT - 20\d\d.*|20\d\d-\d{1,2}\s*$|-\s*\d{1,3}\s*-|Page \d+|\bVisit:?\s*MyCol.*|MyCol\s*l?egeBag\.in.*)\s*$', re.S)
FIG = re.compile(r'\b(figure|fig\.|diagram|given below showing|shown (below|above|in the)|graph|labelled|marked as|structure (given|shown)|following structure|picture|pedigree chart given|floral formula is that of|formula given)\b', re.I)
ROMAN = r'(?:i{1,3}|iv|v|vi{0,3}|ix|x)'


def primes(s):
    s = re.sub(r"\b([35])\s*['′]?\s*[-–]?\s*([ACGTU]{3,})\s*[-–]?\s*([35])\s*['′]?(?![\w′])", r"\1′-\2-\3′", s)
    s = re.sub(r"\b([35])\s*['′]?\s+end\b", r"\1′ end", s)
    s = re.sub(r"\b5\s*_{3,}", "5′ ______", s)
    s = re.sub(r"_{3,}\s*3\b", "______ 3′", s)
    return s


def clean(s, year):
    s = SOL.sub('', s)
    s = PAGE.sub('', s)
    if year == 2009:
        s = s.replace(' ! ', ' – ').replace('!', ' – ')
    s = primes(s).replace(' •', '').replace('•', '')
    s = re.sub(r'[ \t]+', ' ', s).strip()
    return s


def match_columns(stem, opts):
    """Options like '(iii) (i) (iv) (ii)' under a '(a) (b) (c) (d)' header -> 'a-iii, b-i, c-iv, d-ii'."""
    pat = re.compile(rf'^\s*((?:\(\s*{ROMAN}\s*\)\s*){{3,6}})$', re.I)
    bare = re.compile(rf'^\s*((?:{ROMAN}\s*){{3,6}})$', re.I)
    if all(bare.match(v) for v in opts.values()) and re.search(r'\ba\s+b\s+c(\s+d)?(\s+e)?\s*$', stem):
        letters = 'abcde'
        new = {k: ', '.join(f'{letters[i]}-{r.lower()}' for i, r in enumerate(v.split())) for k, v in opts.items()}
        stem = re.sub(r'\s*\ba\s+b\s+c(\s+d)?(\s+e)?\s*$', '', stem)
        return stem, new
    if not all(pat.match(v) for v in opts.values()):
        return stem, opts
    hdr = re.search(r'(\(\s*a\s*\)\s*\(\s*b\s*\)\s*\(\s*c\s*\)(?:\s*\(\s*d\s*\))?(?:\s*\(\s*e\s*\))?)\s*$', stem)
    letters = 'abcde'
    new = {}
    for k, v in opts.items():
        romans = re.findall(rf'\(\s*({ROMAN})\s*\)', v, re.I)
        new[k] = ', '.join(f'{letters[i]}-{r}' for i, r in enumerate(romans))
    if hdr:
        stem = stem[:hdr.start()].rstrip()
    return stem, new


out = []
for r in recs:
    y, n = r['year'], r['q_no']
    key = f'{y}-{n}'
    stem = clean(r['stem_en'], y)
    opts = {k: clean(v, y) for k, v in r['options_en'].items()}
    stem, opts = match_columns(stem, opts)
    ans, note = r['answer'], r['answer_note']
    review = []
    raw_note = note or ''
    m = re.search(r"Unclear answer in source: '([1-4])\*'", raw_note)
    if m:
        ans = 'ABCD'[int(m.group(1)) - 1]
        review.append('Source marks this answer with * (key was disputed or changed by NTA); confirm with the official final key')
    elif note:
        review.append(note)
    has_diag = bool(FIG.search(stem))
    if has_diag:
        review.append('Question depends on a figure/diagram that is not captured yet')
    man = MANUAL.get(key)
    if man:
        if man.get('drop'):
            continue
        stem = man.get('stem', stem)
        opts = man.get('options', opts)
        if 'answer' in man:
            ans = man['answer']
        if 'review' in man:
            review = [man['review']] if man['review'] else []
        has_diag = man.get('has_diagram', has_diag)
        if man.get('note'):
            r['answer_source'] = man['note']
    aud = AUDIT.get(key)
    if aud:
        if 'answer' in aud:
            ans = aud['answer']
        review.append(('Answer audit: ' + aud['reason']) if 'suggest' in aud else aud['reason'])
    if any(not v.strip() for v in opts.values()) or len(stem) < 8:
        review.append('Stem or an option looks incomplete after extraction')
    if ans is None and not review:
        review.append('No answer found in source')
    pid = f"{y}_{r['exam']}_{r['paper']}_{r['set_code'] or 'X'}"
    out.append({
        'id': f'{pid}_q{n}', 'source': 'pyq', 'year': y, 'exam': r['exam'], 'paper': r['paper'],
        'set_code': r['set_code'], 'q_no': n, 'section': 'Biology', 'subject': None,
        'stem_en': stem, 'stem_hi': None, 'options_en': opts, 'options_hi': None,
        'answer': ans, 'answer_source': r['answer_source'], 'style': None,
        'has_diagram': has_diag, 'diagram_path': None, 'extraction_confidence': 0.9,
        'needs_review': bool(review), 'review_reason': '; '.join(dict.fromkeys(review)) or None,
        'source_file': f'{y}_NEET_main.pdf', 'page': None,
    })
json.dump(out, open('/home/claude/pyq/normalized.json', 'w'), ensure_ascii=False, indent=1)
print('normalized', len(out), 'review', sum(o['needs_review'] for o in out), 'diagram', sum(o['has_diagram'] for o in out))
