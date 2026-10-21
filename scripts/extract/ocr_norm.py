"""Clean OCR-parsed questions (scan/YEAR/parsed.json) into the standard record format.

usage: python3 -I ocr_norm.py YEAR  -> scan/YEAR/norm.json
Manual fixes: ocr_manual.json {"YEAR": {"QNO": {stem|options|answer|has_diagram|review|star}}}
"""
import json, re, sys
sys.path.insert(0, '/home/claude/pyqtools')
from classify import style as qstyle

CFG = {
    '2023': dict(set='E1', bot=(101, 150)),
    '2024': dict(set='Q1', bot=(101, 150)),
    '2025': dict(set='45', bot=None),
}
year = sys.argv[1]
cfg = CFG[year]
base = f'/home/claude/pyq/scan/{year}'
recs = json.load(open(f'{base}/parsed.json'))
MAN = json.load(open('/home/claude/pyqtools/ocr_manual.json')).get(year, {})
FIG = re.compile(r'\b(figure|fig\.|diagram|given below showing|shown (below|above|in the)|graph|labelled(?! as)|marked as|structure (given|shown)|following structure|picture|symbols? represents?)\b', re.I)
KEEP_I = re.compile(r'(Statement|List|Column|system|phase|Meiosis|Type|class|Photosystem|PS|Code|Section|Paper)\s+I$', re.I)


def line_clean(l):
    l = l.strip()
    # leading border debris
    l = re.sub(r'^(?:[|\\!;:\'`"\[\]{}()_~,.]+\s*|[yuJjIi]\s+(?=[\d(A-Z]))+', '', l)
    # trailing border debris
    for _ in range(3):
        l = re.sub(r'\s+[|\\!;\]\[{}y/1J]$', '', l)
        if len(l) > 35 and re.search(r'\s+I$', l) and not KEEP_I.search(l):
            l = l[:-2]
        l = l.rstrip(' |\\!')
    return l.strip()


def clean(s):
    lines = [line_clean(l) for l in s.split('\n')]
    s = '\n'.join(l for l in lines if l)
    s = re.sub(r'\bI[l1]\b', 'II', s)
    s = re.sub(r'\bI[l1]I\b', 'III', s)
    s = re.sub(r'\b(Statement|List)\s*\|', r'\1 I', s)
    s = re.sub(r'\b(Statement|List)(I{1,2})\b', r'\1 \2', s)
    s = re.sub(r'\bAis\b', 'A is', s)
    s = re.sub(r'\bAsingle\b', 'A single', s)
    s = re.sub(r'\bRis\b', 'R is', s)
    s = re.sub(r'\b(Statement|List)!', r'\1 I', s)
    s = re.sub(r'\bIL\.', 'II.', s)
    s = re.sub(r'\b(Statement|List) II\b(?=\S)', r'\1 II ', s)
    for a, b in COMMON:
        s = re.sub(a, b, s)
    s = s.replace('—', '–').replace('’', "'").replace('‘', "'")
    s = re.sub(r'[ \t]+', ' ', s)
    return s.strip()


COMMON = [(r'\bAvis\b', 'A is'), (r'\bItis\b', 'It is'), (r'\bWhatis\b', 'What is'), (r'\blodine', 'Iodine'),
          (r'\blleo', 'Ileo'), (r'\bAn(excessive)', r'An \1'), (r'\bina\b', 'in a'), (r'\bAcattle', 'A cattle'),
          (r'\bPS \|\|', 'PS II'), (r'\bPS \|(?!\|)', 'PS I'), (r'(prophase|Prophase|Meiosis|meiosis|Anaphase|Metaphase|Telophase) \|', r'\1 I'),
          (r'\bGAs\b', 'GA3'), (r'(?m)^([A-E])\.\s*[_–-]\s+', r'\1. '), (r'(\d)nm\b', r'\1 nm'),
          (r'\b([Ss]tatement) [|l](?!\w)', r'\1 I'), (r'\b([Ss]tatement) (?:ll|Il|lI)\b', r'\1 II'), (r'\b([Ss]tatement) Il ?is ?', r'\1 II is '),
          (r'\bstatement II is ?incorrect', 'statement II is incorrect'), (r'\bBoth Aand Rare\b', 'Both A and R are'), (r'^A\) is', '(A) is'),
          (r'\b(Each|Who|Why|In|All|Toi?)(of|is|can|the|living|synthesize)\b', r'\1 \2'), (r'\bknownas\b', 'known as'), (r'\bDNA(ligase|recombinase)\b', r'DNA \1'),
          (r'\bAspecialised\b', 'A specialised'), (r'\bAllliving\b', 'All living'), (r'\bAmass\b', 'A mass'),
          (r'(?m)^([A-E])[,\.]+\s*[\'_|]*\s*', r'\1. '), (r'\s+_\s+(?=[IV]+\.)', ' '), (r'\bMline\b', 'M line'), (r'(?<=\S)  +', ' ')]
RN = {1: 'I', 2: 'II', 3: 'III'}


def roman_tok(t):
    """OCR'd roman numeral token (l, ll, Ill, |, 1, H, Hl, tll, lV ...) -> canonical, else None."""
    t = t.strip().replace('H', 'II')
    t = re.sub(r'[IlL1|!it]', 'I', t)
    if re.fullmatch(r'I?[Vv]', t):
        return 'IV'
    if re.fullmatch(r'I{1,3}', t):
        return t
    return None


def fix_list_rows(stem):
    out = []
    for line in stem.split('\n'):
        m = re.match(r'^([A-E])\.\s+(.*?)\s+([IlL1|!iVvH]{1,3})\s*[\.,]\s*\|?\s*(.*)$', line)
        if m and roman_tok(m.group(3)):
            line = f'{m.group(1)}. {m.group(2).lstrip("|_ ")}  {roman_tok(m.group(3))}. {m.group(4).lstrip("=|_ ")}'
        out.append(line)
    return '\n'.join(out)


def fix_match_opt(o):
    """'A-Ill,B-1,C-–II,D-IV' / 'Acll' / 'Al' / 'Belll' -> 'A-III, B-I, C-II, D-IV' (None if not a match option)."""
    parts = [p.strip() for p in re.split(r'\s*,\s*', o.strip()) if p.strip()]
    if len(parts) < 3:
        return None
    out = []
    for p in parts:
        m = re.fullmatch(r'([A-E])\s*(?:c?[-–]+|c|e(?=[lIH]))?\s*([IlL1|!itHVv]{1,4})', p)
        if not m:
            return None
        r = roman_tok(m.group(2))
        if not r:
            return None
        out.append(f'{m.group(1)}-{r}')
    if [x[0] for x in out] != list('ABCDE'[:len(out)]):
        return None
    return ', '.join(out)


def fix_letter_opt(o):
    o = o.replace('€E', 'E').replace('£', 'E').replace('€', 'E')
    m = re.fullmatch(r'(.*?)\s*(are\s*true|aretrue)\s*', re.sub(r'([A-F])(are)', r'\1 \2', o))
    if m:
        r = fix_letter_opt0(m.group(1))
        return r + ' are true' if r else None
    return fix_letter_opt0(o)


def fix_letter_opt0(o):
    """'AandB only', 'B,C, Donly', 'A, Cand D only' -> 'A and B only' etc."""
    t = re.sub(r'\b(only|onl|oniy|Only)\b|(?<=[A-F])(only|onl|Only)\b', ' ', o.replace('&', ' and '))
    t = re.sub(r'(?<=\b[A-F])\.(?=\s*[A-F]\b)', ',', t)
    t = re.sub(r'(?<=[A-F])and|and(?=[A-F])', ' and ', t)
    if re.sub(r'\b[A-F]\b|and|[\s,\.]', '', t):
        return None
    letters = re.findall(r'\b[A-F]\b', t)
    if not letters or (len(letters) == 1 and not re.search(r'onl', o)):
        return None
    only = bool(re.search(r'onl|only|Only', o))
    if 'and' in t:
        body = ', '.join(letters[:-1]) + ' and ' + letters[-1]
    else:
        body = ', '.join(letters)
    return body + (' only' if only else '')


def style2(stem, od, has_diag):
    st = qstyle(stem, od, has_diag)
    if st != 'diagram' and re.search(r'arrange|correct sequen|correct order|sequential steps|increasing order', stem, re.I):
        return 'other'
    if st in ('direct', 'statement-based', 'other') and re.search(r'(?m)^A\.', stem) and re.search(r'(?m)^B\.', stem) \
            and all(re.fullmatch(r'[A-F](, [A-F])*( and [A-F])?( only| are true)?', v) for v in od.values()):
        return 'multi-statement'
    if st == 'other' and not re.search(r'arrange|correct order|ascending|descending|correct sequence', stem, re.I):
        return 'direct'
    return st


out = []
for r in recs:
    n = r['q_no']
    man = MAN.get(str(n), {})
    stem = clean(r.get('stem', ''))
    opts = r.get('options') or ['', '', '', '']
    opts = [re.sub(r'\s+', ' ', clean(o)).strip() for o in opts]
    stem = re.sub(r'\n(?=[a-z(])', ' ', stem)  # join wrapped lines
    stem = fix_list_rows(stem)
    check = []
    for i, o in enumerate(opts):
        mo, lo = fix_match_opt(o), fix_letter_opt(o)
        if mo:
            opts[i] = mo
        elif lo:
            opts[i] = lo
        elif re.match(r'^[A-E](?:\s*[-–]\s*|c)[IlL1|!iVvH]', o) or re.search(r'\bonl\b|[A-E]only', o):
            check.append(i)
    mos = [o for o in opts if re.match(r'^A-[IV]+, B-', o)]
    if mos and (len(mos) < 4 or any(sorted(re.findall(r'-([IV]+)', o)) != ['I', 'II', 'III', 'IV'][:len(re.findall(r'-([IV]+)', o))] for o in mos)):
        check.append('match')
    if check and 'options' not in man and not man.get('ok'):
        print('CHECK', year, n, check, opts)
    ans_raw = man.get('answer_raw', r.get('answer_raw'))
    review = []
    star = man.get('star', r.get('star', False))
    ans = None
    if ans_raw:
        nums = re.findall(r'[1-4]', ans_raw)
        ans = 'ABCD'[int(nums[0]) - 1]
        if len(nums) > 1:
            review.append(f'Source gives more than one answer ({ans_raw}); NTA accepted multiple options')
    if star:
        review.append('Source marks this answer with * (key was disputed or changed by NTA); confirm with the official final key')
    for a, b in man.get('replace', []):
        stem = stem.replace(a, b)
        opts = [o.replace(a, b) for o in opts]
    for i, o in man.get('opt', {}).items():
        opts[int(i)] = o
    if 'stem' in man:
        stem = man['stem']
    if 'options' in man:
        opts = man['options']
    has_diag = man.get('has_diagram', bool(FIG.search(stem)))
    if has_diag and not man.get('diagram_described'):
        review.append('Question depends on a figure/diagram that is not captured yet')
    if man.get('review'):
        review.append(man['review'])
    if ans is None:
        review.append('No answer found in source')
    if any(not o.strip() for o in opts) or len(stem) < 8:
        review.append('Stem or an option looks incomplete after extraction')
    if cfg['bot']:
        subj = 'botany' if cfg['bot'][0] <= n <= cfg['bot'][1] else 'zoology'
    else:
        subj = man.get('subject') or r.get('subject')
    od = dict(zip('ABCD', opts))
    pid = f"{year}_NEET_main_{cfg['set']}"
    out.append({
        'id': f'{pid}_q{n}', 'source': 'pyq', 'year': int(year), 'exam': 'NEET', 'paper': 'main',
        'set_code': cfg['set'], 'q_no': n, 'section': 'Biology', 'subject': subj,
        'stem_en': stem, 'stem_hi': None, 'options_en': od, 'options_hi': None,
        'answer': ans, 'answer_source': f"Answer printed in the source PDF (code {cfg['set']})",
        'style': man.get('style') or style2(stem, od, has_diag),
        'has_diagram': has_diag, 'diagram_path': None, 'extraction_confidence': 0.85,
        'needs_review': bool(review), 'review_reason': '; '.join(dict.fromkeys(review)) or None,
        'source_file': f'{year}_NEET_main.pdf', 'page': r.get('page'),
    })
json.dump(out, open(f'{base}/norm.json', 'w'), ensure_ascii=False, indent=1)
print(year, 'normalized', len(out), 'review', sum(o['needs_review'] for o in out))
