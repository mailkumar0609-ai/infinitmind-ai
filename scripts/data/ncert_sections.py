"""Split the rationalised NCERT Biology textbooks (2026-27 reprint) into numbered sections.

usage: python3 scripts/data/ncert_sections.py <dir with kebo1NN.pdf / lebo1NN.pdf> data/processed/ncert_sections.jsonl
Each output line: {id, chapter_id, number, title, words, text}. The chapter's Summary and Exercises are dropped.
A section that has sub-sections keeps only its own intro text; the sub-sections are separate units.
"""
import glob, json, os, re, subprocess, sys


def small_caps(t):  # "P RIMARY AND S ECONDARY" -> "PRIMARY AND SECONDARY"
    return re.sub(r'\b([A-Z]) (?=[A-Z]{2,})', r'\1', t)


# Titles the PDF text layer garbles (small caps split, a figure label run into the heading line)
TITLE_FIX = {
    'bio11-ch05-s5.9': 'Solanaceae (Description of Some Important Families)',
    'bio11-ch09-s9.1': 'How to Analyse Chemical Composition?', 'bio11-ch10-s10.2': 'M Phase',
    'bio11-ch12-s12.1': 'Do Plants Breathe?', 'bio11-ch14-s14.2.1': 'Respiratory Volumes and Capacities',
    'bio11-ch06-s6.2': 'Anatomy of Dicotyledonous and Monocotyledonous Plants',
    'bio11-ch18-s18.3.1': 'Generation and Conduction of Nerve Impulse', 'bio11-ch19-s19.2.1': 'The Hypothalamus',
    'bio11-ch08-s8.1': 'What is a Cell?', 'bio12-ch01-s1.1': 'Flower – A Fascinating Organ of Angiosperms',
    'bio12-ch02-s2.3': 'Gametogenesis', 'bio12-ch04-s4.1': "Mendel's Laws of Inheritance",
    'bio12-ch04-s4.6.2': 'Sex Determination in Honey Bee', 'bio12-ch05-s5.1': 'The DNA', 'bio12-ch05-s5.3': 'RNA World',
    'bio12-ch05-s5.10': 'DNA Fingerprinting', 'bio12-ch06-s6.2': 'Evolution of Life Forms – A Theory',
    'bio12-ch06-s6.8': 'A Brief Account of Evolution', 'bio12-ch07-s7.3': 'AIDS',
    'bio12-ch03-s3.3': 'Medical Termination of Pregnancy (MTP)', 'bio12-ch03-s3.4': 'Sexually Transmitted Infections (STIs)',
    'bio12-ch09-s9.2': 'Tools of Recombinant DNA Technology', 'bio12-ch09-s9.3': 'Processes of Recombinant DNA Technology',
}


def chapter_units(pdf, cls, no):
    txt = subprocess.run(['pdftotext', pdf, '-'], capture_output=True, text=True).stdout
    lines = [l.strip() for l in txt.splitlines()]
    end = next((i for i, l in enumerate(lines) if re.fullmatch(r'S\s?UMMARY|Summary|E\s?XERCISES|Exercises', l)), len(lines))
    lines = lines[:end]
    cands = []  # every line that looks like a heading of this chapter
    for i, l in enumerate(lines):
        m = re.match(r'^(%d\.\d{1,2}(?:\.\d{1,2})?)\.?\s*(.*)$' % no, l)
        if not m:
            continue
        nxt = next((x for x in lines[i + 1:i + 4] if x), '')  # number printed alone: title on the next non-empty line
        title = m.group(2).strip() or nxt
        if i + 1 < len(lines) and m.group(2).strip() and len(lines[i + 1]) < 40 and re.match(r'^[A-Za-z(]', lines[i + 1]) \
                and title.isupper() == lines[i + 1].isupper() and not lines[i + 1].endswith('.') \
                and not re.match(r'^%d\.\d' % no, lines[i + 1]):
            title += ' ' + lines[i + 1]
        title = small_caps(title).strip()
        if not title or len(title) > 90 or not re.match(r'[A-Z]', title) or re.search(r'Figure|Fig\.|Table', title):
            continue
        cands.append((i, m.group(1), title, [int(x) for x in m.group(1).split('.')[1:]]))
    # longest chain whose numbers strictly increase in text order (the outline box at the chapter start and stray
    # references fall out); ties prefer later positions, i.e. the in-text heading over the outline entry
    best = []
    for k, c in enumerate(cands):
        prev = [best[j] for j in range(k) if cands[j][3] < c[3]]
        top = max(prev, key=lambda t: (t[0], t[1])) if prev else (0, 0, None)
        best.append((top[0] + 1, top[1] + c[0], k, top[2] if prev else None))
    heads = []
    if best:
        node = max(best, key=lambda t: (t[0], t[1]))
        chain = []
        while node is not None:
            chain.append(cands[node[2]])
            node = best[node[3]] if node[3] is not None else None
        heads = chain[::-1]
    units = []
    for k, (i, num, title, _p) in enumerate(heads):
        j = heads[k + 1][0] if k + 1 < len(heads) else len(lines)
        body = ' '.join(l for l in lines[i + 1:j] if l and not re.fullmatch(r'\d+|BIOLOGY|Reprint 20\d\d-\d\d', l))
        body = re.sub(r'\s+', ' ', body).strip()
        units.append({'id': f'bio{cls}-ch{no:02d}-s{num}', 'chapter_id': f'bio{cls}-ch{no:02d}', 'number': num,
                      'title': title.title() if title.isupper() else title, 'words': len(body.split()), 'text': body})
    for u in units:
        u['title'] = TITLE_FIX.get(u['id'], u['title'])
    # chapter intro (before the first heading) becomes section 0
    intro = ' '.join(l for l in lines[:heads[0][0]] if l) if heads else ''
    if len(intro.split()) > 40:
        units.insert(0, {'id': f'bio{cls}-ch{no:02d}-s{no}.0', 'chapter_id': f'bio{cls}-ch{no:02d}', 'number': f'{no}.0',
                         'title': 'Introduction', 'words': len(intro.split()), 'text': re.sub(r'\s+', ' ', intro)})
    return units


def main(src_dir, out):
    rows = []
    for pdf in sorted(glob.glob(os.path.join(src_dir, '**', '*.pdf'), recursive=True)):
        m = re.search(r'([kl])ebo1(\d\d)\.pdf$', pdf)
        if not m:
            continue
        rows += chapter_units(pdf, '11' if m.group(1) == 'k' else '12', int(m.group(2)))
    with open(out, 'w') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print('sections', len(rows), 'chapters', len({r['chapter_id'] for r in rows}), 'words', sum(r['words'] for r in rows))


if __name__ == '__main__':
    main(*sys.argv[1:3])
