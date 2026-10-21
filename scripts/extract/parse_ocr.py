"""Parse tesseract output of the scanned 2023-2025 'Answers & Solutions' papers.

usage: python3 -I parse_ocr.py YEAR FIRST LAST  -> writes /home/claude/pyq/scan/YEAR/parsed.json
"""
import glob, json, re, sys

year, first, last = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
base = f'/home/claude/pyq/scan/{year}'
pages = sorted(glob.glob(f'{base}/pg-*.txt'))
text = ''
page_of = []  # (offset, page_no)
for p in pages:
    no = int(re.search(r'pg-(\d+)\.txt', p).group(1))
    page_of.append((len(text), no))
    t = open(p, encoding='utf-8').read()
    # drop running headers / footers
    t = re.sub(r'(?m)^\s*-\s*\d+\s*-\s*$', '', t)
    t = re.sub(r'(?mi)^.*(Aakash|Corporate Office|Ph\.? ?0?11|www\.|Medical\|IIT|NEET \(UG\)-20\d\d \(Code).*$', '', t)
    text += t + '\n'


def page_at(off):
    pg = page_of[0][1]
    for o, n in page_of:
        if o <= off:
            pg = n
    return pg


def qstart(n):
    return re.compile(rf'(?m)^[^\w\n]{{0,4}}(?:[A-Za-z]\s+)?[^\w\n]{{0,3}}\d?{n}\s*[\.\,]\s+(?=\S)')


ANS = re.compile(r'Answer\s*[\(\[\{]?\s*([1-4](?:\s*[,/&]\s*[1-4])*)\s*\*?\s*[\)\]\}]?', re.I)
OPT = re.compile(r'(?<![\w])\(([1-4])\)\s*')

out, pos = [], 0
for n in range(first, last + 1):
    m = None
    for c in qstart(n).finditer(text, pos):
        nxt = qstart(n + 1).search(text, c.end())
        a = ANS.search(text, c.end())
        if a and (not nxt or a.start() < nxt.start()):
            m = c
            break
    noans = False
    if not m:
        m = qstart(n).search(text, pos)
        if not m:
            out.append({'q_no': n, 'error': 'start not found'})
            continue
        noans = True
    nxt = qstart(n + 1).search(text, m.end())
    if noans:
        end = nxt.start() if nxt else len(text)
        block = text[m.end():end]
        ans_raw, star = None, False
        pos = m.end()
    else:
        a = ANS.search(text, m.end())
        block = text[m.end():a.start()]
        ans_raw = a.group(1)
        star = '*' in text[a.start():a.end() + 2]
        pos = a.end()
    marks = list(OPT.finditer(block))
    # pick the last run of (1)..(4) in order
    seq = None
    for i in range(len(marks) - 3):
        if [marks[i + k].group(1) for k in range(4)] == ['1', '2', '3', '4']:
            seq = marks[i:i + 4]
    rec = {'q_no': n, 'page': page_at(m.start()), 'answer_raw': ans_raw, 'star': star}
    if not seq:
        rec['stem'] = block.strip()
        rec['error'] = 'options not found'
    else:
        rec['stem'] = block[:seq[0].start()].strip()
        opts = []
        for i, s in enumerate(seq):
            end = seq[i + 1].start() if i < 3 else len(block)
            opts.append(re.sub(r'\s+', ' ', block[s.end():end]).strip())
        rec['options'] = opts
    if noans:
        rec['error'] = (rec.get('error','') + ' answer not found').strip()
    out.append(rec)
json.dump(out, open(f'{base}/parsed.json', 'w'), ensure_ascii=False, indent=1)
bad = [r['q_no'] for r in out if 'error' in r]
print(year, 'parsed', len(out), 'problems', bad)
