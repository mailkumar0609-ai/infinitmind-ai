"""Split the rationalised NCERT Physics and Chemistry textbooks (2026-27 reprint) into numbered sections.

usage: python3 scripts/data/ncert_sections_pc.py <dir with keph/leph/kech/lech NNN.pdf> data/processed/ncert_sections_pc.jsonl

Same output as ncert_sections.py (Biology): one line per section {id, chapter_id, number, title, words, text}, ids
like phy11-ch08-s8.2 / che12-ch06-s6.3.1. Part 2 of each book continues the chapter numbers of part 1
(keph201 = Physics 11 chapter 8, kech201 = Chemistry 11 unit 7, leph201 = Physics 12 chapter 9, lech201 =
Chemistry 12 unit 6).

Why a second splitter: these books number in-text questions, worked problems and exercises exactly like section
headings ("1.1 Calculate the mass percentage …"), and the chapter outline box lists "Summary" and "Exercises" on
the first page. So headings are found from the fonts (PyMuPDF): a numbered line set in the bold/display heading face,
whose title does not read as a question. The longest run of strictly increasing numbers is kept (the outline box and
stray references fall out). Text stops at the chapter's Summary / Points to ponder / Exercises.
"""
from __future__ import annotations

import glob
import json
import os
import re
import sys
from collections import Counter

import pymupdf

PC_BOOKS = {'keph': ('phy', 7), 'leph': ('phy', 8), 'kech': ('che', 6), 'lech': ('che', 5)}

# Numbered lines in the heading font that are questions or problems, not headings
QUESTION = re.compile(
    r'^(calculate|write|explain|predict|draw|arrange|show|convert|suggest|what|why|how|which|give|name|define|discuss|'
    r'identify|classify|compare|account|out of|in the|using|complete|illustrate|indicate|determine|find|state|describe|'
    r'distinguish|consider|derive|if|when|for the|for a|an? |do |is |are |can |will |list|mention|at \d|on mixing|two |'
    r'the (rate|decomposition|vapour|partial|hexa|air|depression|conductivity|molar|resistance|standard|half)|'
    r'intext|\d)', re.I)
END = re.compile(r'^(S\s?UMMARY|Summary|summary|E\s?XERCISES|Exercises|exercises|POINTS TO PONDER|Points to Ponder)$')
# Titles the text layer still garbles (letters run together, a formula caught as the title)
TITLE_FIX = {
    'che11-ch03-s3.6': 'Electronic Configurations and Types of Elements: s-, p-, d-, f-Blocks',
    'che11-ch06-s6.1': 'Equilibrium in Physical Processes', 'che12-ch05-s5.6': 'Bonding in Metal Carbonyls',
    'che12-ch05-s5.1': "Werner's Theory of Coordination Compounds", 'che12-ch01-s1.1': 'Types of Solutions',
    'che12-ch01-s1.5': 'Ideal and Non-ideal Solutions', 'che12-ch09-s9.7': 'Method of Preparation of Diazonium Salts',
}
BOLD = re.compile(r'Bold|Demi|Tango|Black|Heavy', re.I)


def chapter_of(pdf: str):
    m = re.fullmatch(r'([kl])(eph|ech)([12])(\d\d)\.pdf', os.path.basename(pdf))
    if not m:
        return None
    subj, part1 = PC_BOOKS[m.group(1) + m.group(2)]
    return subj, '11' if m.group(1) == 'k' else '12', int(m.group(4)) + (part1 if m.group(3) == '2' else 0)


def shifted(w: str) -> str:
    return ''.join(chr(ord(c) + 29) if 'D' <= c <= ']' else c for c in w)


def unshift_all(rows: list[dict]) -> int:
    """Chemistry 11 unit 8 sets much of its body text in a font whose codes are shifted by 29 ("WKLV" = "this",
    "oUJDQLF" = "organic"). A word is decoded when it is not a known word but its decoded form is (known words: every
    lower-case word in the books)."""
    vocab = {w for r in rows for w in re.findall(r'\b[a-z]{2,}\b', r['text'])}
    fixed = 0

    def fix(m):
        nonlocal fixed
        w = m.group(0)
        if w.lower() in vocab or not re.search(r'[D-Z\\\]\[]', w):
            return w
        d = shifted(w)
        if d.lower() in vocab:
            fixed += 1
            return d
        return w
    small = {'of', 'a', 'an', 'in', 'to', 'is', 'it', 'as', 'at', 'be', 'by', 'on', 'or', 'the', 'and', 'are', 'for', 'its', 'we', 'if'}
    for r in rows:
        before = fixed
        r['text'] = re.sub(r"(?<![\w\[(])[A-Za-z][A-Za-z\\\]\[]+(?![\w\]])", fix, r['text'])  # not inside formulas like H3PO4
        if fixed - before > 10:  # a shifted section: short words too ("RI" = "of", "D" = "a")
            r['text'] = re.sub(r"\b[D-Z]{1,3}\b", lambda m: shifted(m.group(0)) if shifted(m.group(0)) in small else m.group(0), r['text'])
    return fixed


SMALL = {'of', 'a', 'an', 'in', 'to', 'is', 'it', 'as', 'at', 'be', 'by', 'on', 'or', 'the', 'and', 'are', 'for', 'its',
         'we', 'if', 'so', 'no', 'do', 'he', 'his', 'has', 'can', 'all', 'one', 'two', 'not', 'was', 'but', 'this'}


def _zipf(w: str) -> float:
    """English word frequency (0 = unknown); a token with anything but letters inside ('7he', 'eleFtrons') is unknown."""
    from wordfreq import zipf_frequency
    core = w.strip(".,;:()'’‘\"-")
    return zipf_frequency(core.lower(), 'en') if re.fullmatch(r'[A-Za-z]+', core) else 0.0


def unshift_line(t: str) -> str:
    """Chemistry 11 units 4 and 8 draw some glyphs with codes shifted down by 29: '7he' = 'The', 'eleFtrons' =
    'electrons', 'WKLV' = 'this', '\\x11' = '.', '\\x15' = '2'. Control characters are always shifted ones; a word is
    decoded when it is not an English word and its decoded form is. Short words ('RI' = 'of') only in a line where
    most long words were shifted."""
    t = re.sub(r'[\x00-\x08\x0b-\x1f]', lambda m: chr(ord(m.group(0)) + 29), t)
    if not re.search(r'[!-\]]', t):
        return t
    def dec(w):  # trailing , . ; : stay (they are real punctuation after a shifted word)
        m = re.fullmatch(r'(.*?)([.,;:]*)', w)
        return ''.join(chr(ord(c) + 29) if '!' <= c <= ']' else c for c in m.group(1)) + m.group(2)
    words = t.split(' ')
    longs = [i for i, w in enumerate(words) if len(w) >= 3]
    hit = 0
    for i in longs:
        w = words[i]
        d = dec(w)
        if (re.search(r'[!-\]]', w) and re.search(r'[A-Za-z]', w) and re.fullmatch(r"[A-Za-z]{3,}[.,;:]?", d)
                and _zipf(w) < 1.0 and _zipf(d) >= 2.5):  # '7.2' stays a number
            words[i] = d
            hit += 1
    out = ' '.join(words)
    if longs and hit >= max(2, 0.2 * len(longs)):  # a shifted line: also words that look English but decode better
        def better(w):
            d = dec(w)
            if len(w) <= 4 and d.lower().strip('.,;:') in SMALL and _zipf(w) < 3:
                return d
            if re.search(r'[!-\]]', w) and re.search(r'[A-Za-z]', w) and re.fullmatch(r"[A-Za-z]{2,}[.,;:]?", d) \
                    and _zipf(d) >= _zipf(w) + 1.5:
                return d
            return w
        out = ' '.join(better(w) for w in words)
        out = re.sub(r'([.?!]\s+)([a-z])', lambda m: m.group(1) + m.group(2).upper(), out)  # the font has no capitals
    return out


def line_text(spans) -> str:
    out, prev = '', None
    for s in spans:
        t = s['text']
        if prev is not None and s['bbox'][0] - prev > 1.2 and not out.endswith(' ') and not t.startswith(' '):
            out += ' '
        out += t
        prev = s['bbox'][2]
    return re.sub(r'\s+', ' ', out).strip()


def clean_title(t: str) -> str:
    t = re.sub(r'^(\d+ )?(\.\d+ )+', '', t)  # "10 .10 .10 Importance" (overlaid number)
    t = re.sub(r'\b([B-HJ-Z]) (?=[A-Z]{2,})', r'\1', t)  # small caps split: "M AGNETIC F IELD"
    t = re.sub(r'\b((?:[A-Za-z] ){3,}[A-Za-z])\b', lambda m: m.group(1).replace(' ', ''), t)  # "n o m e n" -> "nomen"
    t = re.sub(r'(of){2,}', ' of ', t)
    t = re.sub(r'\s+', ' ', t).strip(' .:–-')
    for _ in range(3):  # overlaid heading words: "Rate of a Rate of a Chemical Reaction"
        t = re.sub(r'\b(.{3,80}?)\s+\1(?=\s|$)', r'\1', t, flags=re.I)
    t = re.sub(r"(\w+)’ \1’s", r"\1’s", t)
    t = re.sub(r"’s(?=[a-z])", "’s ", t)
    if t.isupper() or re.search(r'[a-z][A-Z]', t) or t.islower():
        t = t.lower()
        t = re.sub(r"(^|[\s(–-])([a-z])", lambda m: m.group(1) + m.group(2).upper(), t)
        t = re.sub(r"\b(And|Of|The|In|On|To|For|A|An|By|With|Its|At|Or|From)\b", lambda m: m.group(1).lower(), t)
        t = t[0].upper() + t[1:]
    return t


def read_lines(pdf: str):
    """Every text line in reading order: (page, text, size, bold, number-of-pages-this-text-appears-on)."""
    doc = pymupdf.open(pdf)
    rows = []
    for pi, page in enumerate(doc):
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip()]
                if not sp:
                    continue
                t = unshift_line(line_text(sp))
                rows.append((pi, t, sp[0]['size'], bool(BOLD.search(sp[0]['font']) or sp[0]['flags'] & 16)))
    pages = Counter()
    for t in {(p, t) for p, t, size, _ in rows if size <= 9.6}:
        pages[t[1]] += 1
    out = []
    for p, t, size, bold in rows:
        if size > 11.5 and any(o[0] == p and o[1] == t for o in out[-12:]):
            continue  # Chemistry 12 draws each display heading several times on top of itself
        if re.fullmatch(r'Reprint 20\d\d-\d\d|\d{1,3}', t) or (size <= 9.6 and pages[t] >= 3 and len(t) < 60):
            continue  # page number, running header, reprint line
        out.append((p, t, size, bold))
    return out


def chapter_units(pdf: str, subj: str, cls: str, no: int):
    lines = read_lines(pdf)
    end = next((i for i, l in enumerate(lines) if l[0] > 0 and END.match(l[1])), len(lines))
    lines = lines[:end]
    num = re.compile(r'^(%d\.\d{1,2}(?:\.\d{1,2})?)\.?(?:\s+(.*))?$' % no)
    cands = []
    for i, (p, t, size, bold) in enumerate(lines):
        m = num.match(t)
        if not m or not bold or size < 9.5:
            continue
        title, k = (m.group(2) or '').strip(), i + 1
        while k < len(lines) and k <= i + 4 and (not title or (len(title) < 45 and lines[k][3] and abs(lines[k][2] - size) < 0.6
                                                                 and not num.match(lines[k][1]) and len(lines[k][1]) < 45)):
            if lines[k][1] != m.group(1) and lines[k][3]:
                title = (title + ' ' + lines[k][1]).strip()
            elif not lines[k][3] and title:
                break
            k += 1
        if not title or re.match(r'(Table|Fig|Figure)\b', title) or QUESTION.match(title) or '?' in title or len(title) > 95:
            continue
        cands.append((i, m.group(1), clean_title(title), [int(x) for x in m.group(1).split('.')[1:]], k))
    # longest chain of strictly increasing numbers; ties prefer later positions (in-text heading over outline entry)
    best = []
    for k, c in enumerate(cands):
        prev = [j for j in range(k) if cands[j][3] < c[3]]
        top = max(prev, key=lambda j: (best[j][0], best[j][1])) if prev else None
        best.append((best[top][0] + 1 if top is not None else 1, (best[top][1] if top is not None else 0) + c[0], top))
    heads = []
    if best:
        node = max(range(len(best)), key=lambda j: (best[j][0], best[j][1]))
        while node is not None:
            heads.append(cands[node])
            node = best[node][2]
        heads.reverse()
    cid = f'{subj}{cls}-ch{no:02d}'
    units = []
    for k, (i, number, title, _p, body_from) in enumerate(heads):
        j = heads[k + 1][0] if k + 1 < len(heads) else len(lines)
        body = re.sub(r'\s+', ' ', ' '.join(l[1] for l in lines[body_from:j])).strip()
        units.append({'id': f'{cid}-s{number}', 'chapter_id': cid, 'number': number, 'title': TITLE_FIX.get(f'{cid}-s{number}', title),
                      'words': len(body.split()), 'text': body})
    intro = ' '.join(l[1] for l in lines[:heads[0][0]]) if heads else ''
    if len(intro.split()) > 40:
        units.insert(0, {'id': f'{cid}-s{no}.0', 'chapter_id': cid, 'number': f'{no}.0', 'title': 'Introduction',
                         'words': len(intro.split()), 'text': re.sub(r'\s+', ' ', intro).strip()})
    return units


def main(src_dir: str, out: str) -> None:
    rows = []
    for pdf in sorted(glob.glob(os.path.join(src_dir, '**', '*.pdf'), recursive=True)):
        c = chapter_of(pdf)
        if c:
            rows += chapter_units(pdf, *c)
    print('decoded shifted-font words', unshift_all(rows))
    with open(out, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print('sections', len(rows), 'chapters', len({r['chapter_id'] for r in rows}), 'words', sum(r['words'] for r in rows))


if __name__ == '__main__':
    main(*sys.argv[1:3])
