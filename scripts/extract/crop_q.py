"""Crop the image of each figure-dependent question from its source page.

usage: python3 -I crop_q.py ids.json outdir
Text PDFs (2007-2022): word boxes from `pdftotext -bbox`; scanned (2023-25): tesseract TSV on the cropped page image.
Crops from the question number down to the next question's number (or the 'Ans'/'Answer'/'Sol' line).
"""
import json, re, subprocess, sys, os, html
from PIL import Image

ids = json.load(open(sys.argv[1]))
LOOSE = {'2021_NEET_main_M1_q138', '2025_NEET_main_45_q115'}
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
recs = {}
for f in ('/home/claude/pyq/deliver/biology_2007_2025.jsonl',):
    for l in open(f):
        r = json.loads(l)
        recs[r['id']] = r
DPI = 150
log = {}


def words_pdf(pdf, page):
    x = subprocess.run(['pdftotext', '-bbox', '-f', str(page), '-l', str(page), pdf, '-'], capture_output=True, text=True).stdout
    pw = re.search(r'<page width="([\d.]+)" height="([\d.]+)"', x)
    ws = [(float(a), float(b), float(c), float(d), html.unescape(t)) for a, b, c, d, t in
          re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', x)]
    return (float(pw.group(1)), float(pw.group(2))), ws


def words_scan(png):
    x = subprocess.run(['tesseract', png, '-', '--psm', '4', 'tsv'], capture_output=True, text=True).stdout
    ws = []
    for line in x.splitlines()[1:]:
        p = line.split('\t')
        if len(p) == 12 and p[11].strip():
            l, t, w, h = map(int, p[6:10])
            ws.append((l, t, l + w, t + h, p[11]))
    im = Image.open(png)
    return im.size, ws


def is_qnum(w, n):
    return re.fullmatch(rf'(?:Q\.?)?{n}[\.\,]?', w[4]) is not None


def left_ok(w, width):
    return w[0] < width * 0.2 or width * 0.47 < w[0] < width * 0.62


def find_start(ws, n, stem, width, loose=False):
    first = [t for t in re.findall(r'[A-Za-z]{3,}', stem)[:3]]
    for i, w in enumerate(ws):
        if is_qnum(w, n) and left_ok(w, width):
            nxt = ' '.join(x[4] for x in ws[i + 1:i + 12])
            if not first or sum(f in nxt for f in first) >= min(2, len(first)):
                return i
    if loose:
        for i, w in enumerate(ws):
            if is_qnum(w, n) and left_ok(w, width):
                return i
    return None


for qid in ids:
    r = recs[qid]
    y, n = r['year'], r['q_no']
    scanned = y >= 2023
    pdf = f'/home/claude/pyq/in/{y}_NEET_main.pdf'
    found = None
    if scanned:
        base = f'/home/claude/pyq/scan/{y}'
        p = r['page']
        for pg in [p, p - 1, p + 1]:
            png = f'{base}/c-{pg:02d}.png'
            if not os.path.exists(png):
                continue
            size, ws = words_scan(png)
            i = find_start(ws, n, r['stem_en'], size[0], qid in LOOSE)
            if i is not None:
                found = (pg, size, ws, i, png)
                break
    else:
        npages = int(re.search(r'Pages:\s+(\d+)', subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout).group(1))
        for pg in range(1, npages + 1):
            size, ws = words_pdf(pdf, pg)
            i = find_start(ws, n, r['stem_en'], size[0], qid in LOOSE)
            if i is not None:
                found = (pg, size, ws, i, None)
                break
    if not found:
        log[qid] = 'start not found'
        continue
    pg, (W, H), ws, i, png = found
    def qn(w):
        m = re.fullmatch(r'(?:Q\.?)?(\d{1,3})[\.\,]?', w[4])
        return int(m.group(1)) if m else None
    two_col = any(qn(w) is not None and abs(qn(w) - n) <= 12 and qn(w) != n and (w[4][-1] in '.,' or w[4].startswith('Q')) and W * 0.47 < w[0] < W * 0.62 for w in ws)
    if two_col:
        x0, x1 = (0, W / 2) if ws[i][0] < W / 2 else (W / 2, W)
    else:
        x0, x1 = 0, W
    top = ws[i][1]
    end = H
    for w in sorted(ws[i + 1:], key=lambda w: w[1]):
        if w[1] <= top + 5 or not (x0 <= w[0] < x1):
            continue
        if qn(w) is not None and n < qn(w) <= n + 2 and (w[0] - x0) < W * 0.12:
            end = w[1]; break
        if re.fullmatch(r'(Ans\.?|Answer|Sol\.?|Solution|∴|Correct)\b.*', w[4]) and (w[0] - x0) < W * 0.85:
            end = w[1]; break
    if scanned:
        im = Image.open(png)
        box = (int(x0), max(0, int(top) - 12), int(x1), min(H, int(end) - 4))
    else:
        tmp = f'/tmp/claude-0/-home-claude/677c6bfd-8ccf-5540-8be8-b7efa65c08b2/scratchpad/pg_{y}_{pg}'
        if not os.path.exists(tmp + '.png'):
            subprocess.run(['pdftoppm', '-r', str(DPI), '-f', str(pg), '-l', str(pg), '-singlefile', '-png', pdf, tmp])
        im = Image.open(tmp + '.png')
        k = DPI / 72
        box = (int(x0 * k), max(0, int((top - 2) * k)), int(x1 * k), min(im.size[1], int((end - 2) * k)))
    crop = im.crop(box).convert('L')
    if not scanned and end == H and pg + 1 <= npages:
        size2, ws2 = words_pdf(pdf, pg + 1)
        W2, H2 = size2
        tc = any(qn(w) is not None and abs(qn(w) - n) <= 12 and W2 * 0.47 < w[0] < W2 * 0.62 for w in ws2)
        cx0, cx1 = (x0, x1) if tc else (0, W2)
        if tc and x0 > 0:   # continued from right column -> continues in left column of next page
            cx0, cx1 = 0, W2 / 2
        body = [w for w in ws2 if cx0 <= w[0] < cx1 and w[1] > H2 * 0.04]
        end2 = None
        for w in sorted(body, key=lambda w: w[1]):
            if (qn(w) is not None and n < qn(w) <= n + 2 and (w[0] - cx0) < W2 * 0.12) or re.fullmatch(r'(Ans\.?|Answer|Sol\.?|Solution|∴|Correct)\b.*', w[4]):
                end2 = w[1]; break
        if end2 and body:
            top2 = min(w[1] for w in body)
            tmp2 = f'/tmp/claude-0/-home-claude/677c6bfd-8ccf-5540-8be8-b7efa65c08b2/scratchpad/pg_{y}_{pg + 1}'
            if not os.path.exists(tmp2 + '.png'):
                subprocess.run(['pdftoppm', '-r', str(DPI), '-f', str(pg + 1), '-l', str(pg + 1), '-singlefile', '-png', pdf, tmp2])
            im2 = Image.open(tmp2 + '.png')
            k = DPI / 72
            c2 = im2.crop((int(cx0 * k), int((top2 - 4) * k), int(cx1 * k), int((end2 - 2) * k))).convert('L')
            # drop page footer of the first part
            fb = [w for w in ws if w[1] > top and (x0 <= w[0] < x1) and re.search(r'Visit|MyCollege|Free Coaching|Page \d+|www\.', w[4])]
            if fb:
                cut = int((min(w[1] for w in fb) - 4 - (top - 2)) * k)
                if cut > 20: crop = crop.crop((0, 0, crop.size[0], cut))
            joined = Image.new('L', (max(crop.size[0], c2.size[0]), crop.size[1] + c2.size[1] + 6), 255)
            joined.paste(crop, (0, 0)); joined.paste(c2, (0, crop.size[1] + 6))
            crop = joined
            end = -1
    # trim blank margins
    from PIL import ImageOps
    inv = ImageOps.invert(crop)
    bb = inv.point(lambda v: 255 if v > 40 else 0).getbbox()
    if bb:
        crop = crop.crop((max(0, bb[0] - 10), max(0, bb[1] - 10), min(crop.size[0], bb[2] + 10), min(crop.size[1], bb[3] + 10)))
    crop.save(f'{out}/{qid}.png', optimize=True)
    log[qid] = {'page': pg, 'h': crop.size[1], 'to_page_end': end == H}
json.dump(log, open(f'{out}/_log.json', 'w'), indent=1)
bad = {k: v for k, v in log.items() if not isinstance(v, dict) or v['to_page_end']}
print('done', len(log), 'check:', bad)
