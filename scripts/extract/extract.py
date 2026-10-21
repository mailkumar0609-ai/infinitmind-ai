"""Column-aware extraction: split a page only where a real empty vertical gutter exists near the middle."""
import pdfplumber, sys, os, logging
logging.getLogger('pdfminer').setLevel(logging.ERROR)

def gutter(pg):
    W = pg.width
    chars = [c for c in pg.chars if c['text'].strip()]
    if len(chars) < 200:
        return None
    lo, hi = int(W * 0.38), int(W * 0.62)
    occupied = [0] * (hi - lo)
    for c in chars:
        a, b = int(c['x0']), int(c['x1']) + 1
        for x in range(max(a, lo), min(b, hi)):
            occupied[x - lo] += 1
    # longest run of empty columns
    best, run, start, bstart = 0, 0, 0, 0
    for i, v in enumerate(occupied):
        if v == 0:
            if run == 0: start = i
            run += 1
            if run > best: best, bstart = run, start
        else:
            run = 0
    if best >= 6:
        x = lo + bstart + best / 2
        left = sum(1 for c in chars if c['x1'] <= x)
        right = sum(1 for c in chars if c['x0'] >= x)
        if left > 80 and right > 80:
            return x
    return None

FORCE_MID = set(os.environ.get('FORCE_MID', '').split(','))

def page_text(pg, y=''):
    x = pg.width / 2 if y in FORCE_MID and len(pg.chars) > 200 else gutter(pg)
    if x is None:
        return pg.extract_text() or ''
    return (pg.crop((0, 0, x, pg.height)).extract_text() or '') + '\n' + (pg.crop((x, 0, pg.width, pg.height)).extract_text() or '')

FIX = {'\uf0a2': '′', '\uf8e7': '—', '\uf06c': 'λ', '\uf0c5': '⊕', '': '→', '': '×', '': '°', '': '−', '': '≤', '': '≥', '': 'α', '': 'β', '': 'γ', '': 'μ'}
for f in sys.argv[1:]:
    y = os.path.basename(f)[:4]
    with pdfplumber.open(f) as p:
        out = [f'@@PAGE {i+1}\n' + page_text(pg, y) for i, pg in enumerate(p.pages)]
    t = '\n'.join(out)
    for a, b in FIX.items():
        t = t.replace(a, b)
    open(f'/home/claude/pyq/txt/{y}.txt', 'w').write(t)
    print(y, end=' ')
