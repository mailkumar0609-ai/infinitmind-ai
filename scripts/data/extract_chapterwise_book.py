"""Extract questions (stem, options, year labels, book topic heading) and the answer key from the
MTG chapterwise Biology PDF. Hints & Explanations are skipped entirely (not used, rule 6).
usage: python3 -I mtg_extract.py src.pdf out.jsonl
"""
import json, re, sys
import pymupdf

CHAPTER_PAGES = None  # detected


def ordered_lines(page):
    W = page.rect.width
    mid = W / 2
    blocks = [b for b in page.get_text('blocks') if b[6] == 0 and b[4].strip()]
    H = page.rect.height
    # drop running header/footer
    blocks = [b for b in blocks if not (b[1] < 40 and re.search(r'MT Chapterwise|^\d+\s*$', b[4].strip())) and not (b[3] > H - 25)]
    full = sorted([b for b in blocks if b[0] < mid - 40 and b[2] > mid + 40], key=lambda b: b[1])
    rest = [b for b in blocks if b not in full]
    out, top = [], -1
    for sep in full + [None]:
        bottom = sep[1] if sep else 1e9
        band = [b for b in rest if top - 2 <= b[1] < bottom]
        for col in (0, 1):
            for b in sorted([b for b in band if (b[0] >= mid - 40) == bool(col)], key=lambda b: (b[1], b[0])):
                out.extend(b[4].splitlines())
        if sep:
            out.extend(sep[4].splitlines())
            top = sep[3]
    return [l.rstrip() for l in out]


YEAR_LAB = re.compile(r'\(((?:(?:Mains?|NEET(?:-I{1,2})?|Karnataka NEET|Odisha NEET|NEET-I|NEET-II|Prelims?)?\s*(?:19[89]\d|20[0-2]\d)\s*,?\s*)+)\)\s*$')
Q_START = re.compile(r'^(\d{1,3})\.(?!\d)\s*(.*)$')
TOPIC = re.compile(r'^(\d{1,2})\.(\d{1,2})\s+([A-Z].*)$')
CTRL = re.compile(r'[\x00-\x08\x0b-\x1f]')
OPT = re.compile(r'\(([a-d])\)\s*')


def parse_labels(s):
    labs = []
    for m in re.finditer(r'((?:Mains?|Karnataka NEET|Odisha NEET|NEET-II|NEET-I|NEET|Prelims?)?)\s*((?:19|20)\d\d)(\s*Cancelled)?', s):
        pre = m.group(1).strip()
        y = int(m.group(2))
        if m.group(3):
            labs.append([y, 'cancelled'])
            continue
        kind = {'Main': 'mains', 'Mains': 'mains', 'Karnataka NEET': 'karnataka', 'Odisha NEET': 'odisha',
                'NEET-II': 'neet2', 'NEET-I': 'main', 'NEET': 'main', '': 'main', 'Prelims': 'main', 'Prelim': 'main'}[pre]
        labs.append([y, kind])
    return labs


def main(src, out):
    d = pymupdf.open(src)
    chap_starts = [i for i, p in enumerate(d) if re.search(r'^\s*CHAPTER\s*$', p.get_text(), re.M)]
    recs = []
    for ci, start in enumerate(chap_starts):
        end = chap_starts[ci + 1] if ci + 1 < len(chap_starts) else len(d)
        lines = []
        for pi in range(start, end):
            lines += [CTRL.sub(' ', l) for l in ordered_lines(d[pi])]
        # drop running headers: a page number next to the book name or the chapter name
        names = {'MT Chapterwise Topicwise Solutions Biology'}
        first = [l.strip() for l in lines[:6] if l.strip() and l.strip() != 'CHAPTER' and not l.strip().isdigit()]
        cleaned, i = [], 0
        while i < len(lines):
            a = lines[i].strip()
            b = lines[i + 1].strip() if i + 1 < len(lines) else ''
            if a.isdigit() and (b in names or (first and b == first[0])):
                i += 2
                continue
            if (a in names or (first and a == first[0] and i > 6)) and b.isdigit():
                i += 2
                continue
            if a in names:
                i += 1
                continue
            cleaned.append(lines[i])
            i += 1
        lines = cleaned
        # split sections
        txt = '\n'.join(lines)
        k = txt.find('ANSWER KEY')
        h = txt.find('Hints & Explanations', k)
        qtxt, ktxt = txt[:k], txt[k:h if h > 0 else None]
        key = {int(a): b.upper() for a, b in re.findall(r'(\d{1,3})\.\s*\(([a-d])\)', ktxt)}
        # chapter title = first lines after CHAPTER / number
        ql = qtxt.splitlines()
        title_lines = []
        j = 0
        while j < len(ql) and not TOPIC.match(ql[j].strip()):
            s = ql[j].strip()
            if s and s != 'CHAPTER' and not s.isdigit():
                title_lines.append(s)
            j += 1
        title = ' '.join(title_lines)
        topic, cur = None, None
        qs = []
        for raw in ql[j:]:
            s = raw.strip()
            if not s:
                continue
            m = TOPIC.match(s)
            if m and int(m.group(1)) == (ci + 1 if ci < 22 else ci + 1 - 22):
                topic = f'{m.group(1)}.{m.group(2)} {m.group(3)}'
                continue
            m = Q_START.match(s)
            if m and (cur is None or int(m.group(1)) == cur['n'] + 1):
                cur = {'n': int(m.group(1)), 'topic': topic, 'text': m.group(2)}
                qs.append(cur)
                continue
            if cur is not None:
                cur['text'] += ' ' + s
        for q in qs:
            t = re.sub(r'\s+', ' ', q['text']).strip()
            labs = []
            # the year label is the last '(... 19xx/20xx ...)' group; anything after it is page furniture
            # (running header, figure labels, a wrapped topic heading)
            lms = [m for m in re.finditer(r'\(([^()]*?(?:19[89]\d|20[0-2]\d)[^()]*)\)', t)
                   if re.fullmatch(r'(?:\s*(?:Mains?|Karnataka NEET|Odisha NEET|NEET-II|NEET-I|NEET|Prelims?)?\s*(?:19[89]\d|20[0-2]\d)(?:\s*Cancelled)?\s*,?)+\s*', m.group(1))]
            if lms:
                lm = lms[-1]
                labs = parse_labels(lm.group(1))
                t = t[:lm.start()].strip()
            parts = OPT.split(t)
            stem = parts[0].strip()
            opts = {}
            for a in range(1, len(parts) - 1, 2):
                opts[parts[a].upper()] = parts[a + 1].strip().rstrip('.')
            recs.append(dict(chapter_no=ci + 1, chapter_title=title, q_no=q['n'], topic=q['topic'], stem=stem,
                             options=opts, labels=labs, key=key.get(q['n'])))
    with open(out, 'w') as f:
        for r in recs:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print(len(recs))


if __name__ == '__main__':
    main(*sys.argv[1:3])
