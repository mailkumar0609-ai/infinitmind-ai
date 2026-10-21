import pdfplumber, re, logging
logging.getLogger('pdfminer').setLevel(logging.ERROR)
LAB = re.compile(r'^(\(\d\)|\d{1,3}\.)$')
out = []
with pdfplumber.open('/home/claude/pyq/in/2009_NEET_main.pdf') as p:
    for i, pg in enumerate(p.pages):
        ws = pg.extract_words(x_tolerance=1.2)
        tops = sorted({round(w['top'], 1) for w in ws if not LAB.match(w['text'])})
        for w in ws:
            w['t'] = round(w['top'], 1)
            if LAB.match(w['text']):
                cands = [t for t in tops if 5.5 <= w['t'] - t <= 10.5]
                if cands:
                    w['t'] = max(cands)
        lines = {}
        for w in ws:
            key = min(lines, key=lambda k: abs(k - w['t'])) if lines else None
            if key is not None and abs(key - w['t']) <= 2.5:
                lines[key].append(w)
            else:
                lines[w['t']] = [w]
        txt = [' '.join(x['text'] for x in sorted(lines[k], key=lambda x: x['x0'])) for k in sorted(lines)]
        out.append(f'@@PAGE {i+1}\n' + '\n'.join(txt))
t = '\n'.join(out)
# move question number from after the first stem line to the front:  "Stem...\n54. rest" -> "54. Stem... rest"
t = re.sub(r'(?m)^(?!\(|\d{1,3}\.)(.+)\n(\d{1,3})\.\s*(.*)$', lambda m: f"{m.group(2)}. {m.group(1)} {m.group(3)}".rstrip(), t)
open('/home/claude/pyq/txt/2009.txt', 'w').write(t)
t = open('/home/claude/pyq/txt/2009.txt').read()
t = t.replace('Correct choice :', '').replace('\uf0a2', '′').replace('\uf06c', 'λ')
t = re.sub(r'(?m)^(\d{1,3}\.)\s*@@PAGE \d+\s*', r'\1 ', t)
t = re.sub(r'(?m)^(\d{1,3}\.)\s*BIOLOGY\s*', r'\1 ', t)
t = re.sub(r'(?m)^"\s*\((\d)\)\s*$', r'CORRECT (\1)', t)
t = re.sub(r'(?m)^(\d{1,3}\.)\s+', r'\1 ', t)
t = re.sub(r'(?m)^(?!\(|\d{1,3}\.|CORRECT)(.+)\nSol:\s*$', r'Sol: \1', t)
t = t.replace('$%', '→')
open('/home/claude/pyq/txt/2009.txt', 'w').write(t)
