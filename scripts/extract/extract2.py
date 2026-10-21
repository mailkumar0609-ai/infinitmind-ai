"""Character-level extraction that keeps sub/superscripts inline (C₄, CO₂, F₁, Na⁺, Iᴬ) and handles two columns."""
import os, sys, statistics, logging
import pdfplumber
logging.getLogger('pdfminer').setLevel(logging.ERROR)
sys.path.insert(0, '/home/claude/pyqtools')

SUB = str.maketrans('0123456789+-', '₀₁₂₃₄₅₆₇₈₉₊₋')
SUP = str.maketrans('0123456789+-AB', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ᴬᴮ')
FIX = {'': '′', '': '—', '': 'λ', '': '⊕', '': '→', '': '×', '': '°',
       '': '−', '': '≤', '': '≥', '': 'α', '': 'β', '': 'γ', '': 'μ'}


def build_lines(chars):
    chars = [c for c in chars if c['text'] not in ('', None)]
    if not chars:
        return []
    sizes = [c['size'] for c in chars if c['text'].strip()]
    med = statistics.median(sizes) if sizes else 10
    big = [c for c in chars if c['size'] >= 0.82 * med or not c['text'].strip().isalnum()]
    small = [c for c in chars if c not in big]
    # cluster big chars into lines by their vertical centre
    big.sort(key=lambda c: (round((c['top'] + c['bottom']) / 2), c['x0']))
    lines = []
    for c in big:
        mid = (c['top'] + c['bottom']) / 2
        for L in lines:
            if abs(L['mid'] - mid) <= 0.45 * med:
                L['chars'].append(c); break
        else:
            lines.append({'mid': mid, 'top': c['top'], 'bottom': c['bottom'], 'chars': [c]})
    for L in lines:
        L['top'] = min(c['top'] for c in L['chars']); L['bottom'] = max(c['bottom'] for c in L['chars'])
    # attach small chars to the line they overlap; mark them as sub/superscript
    for c in small:
        cm = (c['top'] + c['bottom']) / 2
        best = min(lines, key=lambda L: abs(L['mid'] - cm)) if lines else None
        if best and abs(best['mid'] - cm) <= 0.9 * med:
            c = dict(c)
            c['script'] = 'sub' if cm > best['mid'] + 0.12 * med else ('sup' if cm < best['mid'] - 0.12 * med else None)
            best['chars'].append(c)
        else:
            lines.append({'mid': cm, 'top': c['top'], 'bottom': c['bottom'], 'chars': [c]})
    out = []
    for L in sorted(lines, key=lambda L: L['mid']):
        cs = sorted(L['chars'], key=lambda c: c['x0'])
        s, prev = '', None
        for c in cs:
            t = c['text']
            if c.get('script') == 'sub':
                t = t.translate(SUB)
            elif c.get('script') == 'sup':
                t = t.translate(SUP)
            if prev is not None:
                gap = c['x0'] - prev['x1']
                if gap > 0.22 * min(prev['size'], c['size']) and not s.endswith(' '):
                    s += ' '
            s += t
            prev = c
        out.append(s.strip())
    return [l for l in out if l]


def gutter(chars, W):
    lo, hi = int(W * 0.38), int(W * 0.62)
    occ = [0] * (hi - lo)
    for c in chars:
        if not c['text'].strip():
            continue
        for x in range(max(int(c['x0']), lo), min(int(c['x1']) + 1, hi)):
            occ[x - lo] += 1
    best = run = start = bstart = 0
    for i, v in enumerate(occ):
        if v == 0:
            if run == 0: start = i
            run += 1
            if run > best: best, bstart = run, start
        else:
            run = 0
    if best >= 6:
        x = lo + bstart + best / 2
        if sum(1 for c in chars if c['x1'] <= x) > 80 and sum(1 for c in chars if c['x0'] >= x) > 80:
            return x
    return None


def page_text(pg, force_mid):
    chars = pg.chars
    if len(chars) < 50:
        return '\n'.join(build_lines(chars))
    x = pg.width / 2 if force_mid else gutter(chars, pg.width)
    if x is None:
        return '\n'.join(build_lines(chars))
    left = [c for c in chars if (c['x0'] + c['x1']) / 2 < x]
    right = [c for c in chars if (c['x0'] + c['x1']) / 2 >= x]
    return '\n'.join(build_lines(left)) + '\n' + '\n'.join(build_lines(right))


if __name__ == '__main__':
    force = set(os.environ.get('FORCE_MID', '').split(','))
    for f in sys.argv[1:]:
        y = os.path.basename(f)[:4]
        with pdfplumber.open(f) as p:
            out = [f'@@PAGE {i+1}\n' + page_text(pg, y in force) for i, pg in enumerate(p.pages)]
        t = '\n'.join(out)
        for a, b in FIX.items():
            t = t.replace(a, b)
        open(f'/home/claude/pyq/txt2/{y}.txt', 'w').write(t)
        print(y, end=' ', flush=True)
