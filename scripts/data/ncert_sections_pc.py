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
    return ''.join(chr(ord(c) + 29) if 'D' <= c <= ']' or c in '!%&$#@' else c for c in w)


def unshift_all(rows: list[dict]) -> int:
    """Chemistry 11 unit 8 sets much of its body text in a font whose codes are shifted by 29 ("WKLV" = "this",
    "oUJDQLF" = "organic"). A word is decoded when it is not a known word but its decoded form is (known words: every
    lower-case word in the books)."""
    vocab = {w for r in rows for w in re.findall(r'\b[a-z]{2,}\b', r['text'])}
    fixed = 0

    def fix(m):
        nonlocal fixed
        w = m.group(0)
        if len(w) < 3 or w.lower() in vocab or not re.search(r'[D-Z\\\]\[%&$#@!]', w) or _zipf(w) >= 1.0 \
                or FORMULA.fullmatch(w):
            return w  # 'pH', 'Kc', 'Le', 'Si', formulas ('NaOH', not 'kale') and real words stay
        d = shifted(w)
        if d.lower() in vocab:
            fixed += 1
            return d
        return w
    small = {'of', 'a', 'an', 'in', 'to', 'is', 'it', 'as', 'at', 'be', 'by', 'on', 'or', 'the', 'and', 'are', 'for', 'its', 'we', 'if'}
    for r in rows:
        before = fixed
        r['text'] = re.sub(r"(?<![\w\[(∆\uf044])[A-Za-z%&$#@!][A-Za-z\\\]\[]+(?![\w\]])", fix, r['text'])  # not inside formulas like H3PO4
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


QUOTES = {'µ': '‘', '¶': '’', '³': '“', '´': '”', '²': '–', 'ð': '×'}  # fully shifted face: quotes, dash, times
QUOTES_PART = {'²': '–', 'ð': '×', 'Á': 'fl', '·': '’', '¶': '‘'}  # partly shifted face ('Áuorine', '¶Kernel·')


def _shift(t: str, full: bool | None = None, glyphs: set[str] | None = None) -> str:
    """Decode one run of the shifted font: a shifted glyph's code is 29 below the real one ('WKLV' = 'this',
    '96(35' = 'VSEPR', '1+3' = 'NH3'). In the fully shifted face (Chemistry 11 unit 8) a raw lower-case letter is a
    capital ('bHU]LOLXV' = 'Berzelius'); in the partly shifted face (unit 4) raw lower-case letters are real.
    full=None guesses the face from this run alone; glyphs limits which codes are shifted (default: all up to ']')."""
    if full is None:
        letters = [c for c in t if c.isalpha()]
        full = bool(letters) and sum(c.islower() for c in letters) < 0.25 * len(letters)
    def shifted(c):
        return c != ' ' and ord(c) <= 93 and (glyphs is None or c in glyphs or ord(c) < 32)

    def word(w):
        # full face: a raw lower-case letter is a capital at the start of a shifted word ('tKXV' = 'Thus') and in a
        # word with no shifted letter, which is a formula ('ch3' = 'CH3', '–oh' = '–OH'); elsewhere it is real
        # ('IRUPXODs' = 'formulas'; 'sp2' hybrid orbitals stay lower case)
        formula = full and not any(shifted(c) and c.isalpha() for c in w) and re.search('[a-z]', w) \
            and not re.fullmatch(r'\W*(sp\d?d?\d?|[spdf])\W*', w)  # orbitals stay lower case
        if full and not formula and sum('a' <= c <= 'z' for c in w[1:]) >= 2:
            # a formula mixing shifted small letters with raw capitals: 'nDscn' = 'NaSCN', ')H(cn)' = 'Fe(CN)'
            cand = ''.join(chr(ord(c) + 29) if shifted(c) else c.upper() for c in w)
            core = re.sub(r'^[a-z]', '', cand.strip('.,;:'))  # 'aCN' ends a formula begun in the span before
            if FORMULA.fullmatch(core) and re.search('[A-Z].*[A-Z]', core):
                return ''.join(QUOTES.get(c, c) for c in cand)
        first = next((i for i, c in enumerate(w) if c.isalpha()), -1)  # '\x15nD' = '2Na': the digit comes first
        out = []
        for i, c in enumerate(w):
            if shifted(c):
                out.append(chr(ord(c) + 29))
            elif full and 'a' <= c <= 'z' and (formula or (i == first and any(shifted(x) and x.isalpha() for x in w[i + 1:]))):
                out.append(c.upper())
            else:
                out.append(QUOTES.get(c, c) if full else QUOTES_PART.get(c, c))
        return ''.join(out)
    return ' '.join(word(w) for w in t.split(' '))


def _english(w: str) -> bool:
    core = w.strip(".,;:()'’‘\"-?!")
    return len(core) >= 3 and _zipf(core) >= 3.0


def _evidence(t: str) -> int:
    """How many more English words a span has decoded than as printed (words of 3+ letters; a control character
    is always a shifted glyph and counts too)."""
    raw, dec = t.split(' '), _shift(t).split(' ')
    if len(raw) != len(dec):
        return 0
    n = sum(_english(d) - _english(r) for r, d in zip(raw, dec) if r != d)
    return n + len(re.findall(r'[\x00-\x08\x0b-\x1f]', t))


def decode_spans(spans: list[dict]) -> list[dict]:
    """Decode the spans of one line that are set in the shifted font. A span is decoded when that turns at least two
    of its words into English, or one when the line as a whole has at least two such words; a span of only short
    words ('D', 'RI' = 'a', 'of') follows a clearly shifted line. Real text ('pH', 'Kc', 'Le Chatelier', 'Si',
    'point D') never gains English words by decoding, so it stays as printed."""
    ev = [_evidence(s['text']) for s in spans]
    line = sum(e for e in ev if e > 0)
    out = []
    for s, e in zip(spans, ev):
        t = s['text']
        short = all(len(w.strip('.,;:')) <= 2 for w in t.split()) and _shift(t).strip().lower().strip('.,;:') in SMALL | {'a'}
        if e >= 2 or (e >= 1 and line >= 2) or (e == 0 and short and line >= 3):
            t = _shift(t)
        out.append({**s, 'text': t})
    return out


def unshift_line(t: str) -> str:
    """One line of text as a single span (for tests and callers without span data)."""
    return decode_spans([{'text': t, 'bbox': (0, 0, 0, 0)}])[0]['text']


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


def font_maps(lines: list[list[dict]]) -> dict[str, tuple[set[str], bool]]:
    """For every embedded font (by subset name, e.g. 'UTGREE+Bookman-Light') whose glyph codes are shifted: which
    glyphs are shifted, and whether raw lower-case letters stand for capitals.

    A font is shifted when, across all its spans, decoding turns many more words into English than it spoils (real
    text loses words: 'pH' -> 'pe', 'Kc' -> 'hc'). Some faces are only partly shifted ('In order' is printed right,
    'eleFtron' and '96(35' = 'VSEPR' are not), so each glyph is voted on: a glyph inside a word that only reads as
    English decoded is shifted, one inside a word that only reads as printed is real; unvoted glyphs (formula letters
    like '&' in '1a&l' = 'NaCl') follow the font. Symbol and maths fonts are never shifted."""
    score, n, low, letters = Counter(), Counter(), Counter(), Counter()
    votes: dict[str, Counter] = {}
    strong: dict[str, Counter] = {}  # strong votes only, for mostly-real fonts
    for sp in lines:
        for s in sp:
            f, t = s['font'], s['text']
            score[f] += _evidence(t)
            n[f] += 1
            low[f] += sum(c.islower() for c in t)
            letters[f] += sum(c.isalpha() for c in t)
            v = votes.setdefault(f, Counter())
            sv = strong.setdefault(f, Counter())
            for w in t.split():
                d = _shift(w, False)
                if d == w:
                    continue
                e_raw, e_dec = _english(w), _english(d)
                # a strong vote: a real word of 4+ letters, partly printed right ('tKeir', '7Kis'); never digits only
                strong_vote = e_dec and not e_raw and re.search('[a-z]', w) and len(re.sub('[^A-Za-z]', '', d)) >= 4
                for c in set(w):
                    if c != ' ' and ord(c) <= 93:
                        v[c] += (e_dec and not e_raw) - (e_raw and not e_dec)
                        sv[c] += bool(strong_vote)
    out = {}
    for f in n:
        if re.search(r'Symbol|Math|Euclid', f):
            continue
        if n[f] >= 20 and score[f] >= 0.3 * n[f]:
            glyphs = {chr(i) for i in range(1, 94) if chr(i) != ' ' and votes[f][chr(i)] >= 0}
            out[f] = (glyphs, low[f] < 0.25 * letters[f])
        else:  # mostly real text, a few glyphs mis-mapped ('XPEer oI' = 'number of'); decided word by word
            glyphs = {c for c, k in strong[f].items() if k >= 3}
            if glyphs:
                out[f] = (glyphs, None)
    return out


ELEMENTS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr '
            'Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pt Au Hg Tl Pb Bi Po U Pu Th R X').split()
FORMULA = re.compile(r'(?:\d*(?:%s)\d*|[()\[\]+–=≡\-])+' % '|'.join(sorted(ELEMENTS, key=len, reverse=True)))


def decode_with(t: str, fmap: tuple[set[str], bool | None] | None) -> str:
    """Decode one span with its font's map (see font_maps): whole for a shifted font; word by word for a mostly-real
    font (a word is changed only when it then reads as English and did not before); control characters always."""
    ctrl = re.sub(r'[\x00-\x08\x0b-\x1f]', lambda m: chr(ord(m.group(0)) + 29), t)
    if fmap is None:
        return ctrl
    glyphs, full = fmap
    if full is not None:
        return _shift(t, full, glyphs)
    words = ctrl.split(' ')
    for i, w in enumerate(words):
        if FORMULA.fullmatch(w.strip('.,;:()')):  # already a formula ('NaOH', 'KMnO4')
            continue
        if not re.search('[a-z]', w):  # all capitals and digits: a formula or an acronym ('HSO4', 'NCERT')
            f = re.sub(r'[!-\'*@](?=[a-z])|(?<=[A-Za-z])[!-\'*@]', lambda m: chr(ord(m.group(0)) + 29), w)
            if f != w and FORMULA.fullmatch(f.strip('.,;:')) and not FORMULA.fullmatch(w.strip('.,;:')):
                words[i] = f
            continue
        if any(c in glyphs for c in w):
            d = _shift(w, False, glyphs)
            core = d.strip('.,;:').lower()
            if (_english(d) and not _english(w)) or (core in SMALL and w.strip('.,;:').lower() not in SMALL):
                words[i] = d  # 'oI' = 'of'
                continue
        d = _shift(w, False)  # a rarer mis-mapped glyph: 'SroSene' = 'propene'
        if len(re.sub('[^A-Za-z]', '', d)) >= 4 and _zipf(w) < 1.0 and _zipf(d) >= 2.5 \
                and not FORMULA.fullmatch(w.strip('.,;:()')):  # 'NaOH' stays (not 'kale')
            words[i] = d
        else:  # formulas: '%r' = 'Br', '21a' = '2Na' (a symbol, or a digit before a small letter, stands for a capital)
            f = re.sub(r'[!-\'*@](?=[a-z])|(?<=[A-Za-z])[!-\'*@]|\d(?=[a-z])', lambda m: chr(ord(m.group(0)) + 29), w)
            if f != w and FORMULA.fullmatch(f.strip('.,;:')) and not FORMULA.fullmatch(w.strip('.,;:')):
                words[i] = f
    return ' '.join(words)


# The Adobe Symbol font draws Greek at Latin codes; a subset without a Unicode map gives 'q' for θ, 'D' for Δ,
# 'm' for µ. Capitals that look Latin (A, B, E, H, K, M, N, O, T...) stand for the Latin letter ('B' field, 'ΔH').
SYMBOL = dict(zip('abcdefghijklmnpqrstuvwxyzDFGJLPQSUVWXY', 'αβχδεφγηιϕκλµνπθρστυϖωξψζ∆ΦΓϑΛΠΘΣΥςΩΞΨ'))
SYMBOL.update({'ç': '|', 'ú': '|', 'º': '≡', 'Ð': '∠', 'Ä': '⊗'})  # bracket pieces (cell notation), C≡N, ∠BCA
SYMBOL.update(zip('ΑΒΕΗΙΚΜΝΟΡΤΧΖ', 'ABEHIKMNOPTXZ'))  # Unicode-mapped look-alikes: '∆Η' = '∆H'


def symbol_fonts(lines: list[list[dict]]) -> dict[str, bool]:
    """Symbol-font subsets on these lines -> True when the subset is itself shifted by 29 (only capitals, among them
    'V' or 'E', which plain Symbol uses for ς and Ε: Chemistry 11 units 8-9 'V' = σ, 'S' = π, 'E' = β, 'P' = µ)."""
    letters: dict[str, set[str]] = {}
    for sp in lines:
        for s in sp:
            if 'Symbol' in s['font']:
                letters.setdefault(s['font'], set()).update(c for c in s['text'] if 'A' <= c <= 'z' and c.isalpha())
    return {f: bool(ls) and all(c.isupper() for c in ls) and bool(ls & {'V', 'E'}) for f, ls in letters.items()}


def symbol_text(t: str, shifted: bool) -> str:
    if shifted:
        t = re.sub('[A-Z\x00-\x08\x0b-\x1f]', lambda m: chr(ord(m.group(0)) + 29), t)  # '\x03' = ' '
    return ''.join(SYMBOL.get(c, c) for c in t)


def read_lines(pdf: str):
    """Every text line in reading order: (page, text, size, bold, number-of-pages-this-text-appears-on).
    Spans in a shifted font are decoded whole (words, formulas like '1a&l' = 'NaCl', single letters like 'D' = 'a');
    in any other font only control characters, which are always shifted glyphs ('\\x10' = '-')."""
    pymupdf.TOOLS.set_subset_fontnames(True)  # tell apart two subsets of the same face, one shifted, one not
    doc = pymupdf.open(pdf)
    raw = []
    for pi, page in enumerate(doc):
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                sp = [s for s in l['spans'] if s['text'].strip()]
                if sp:
                    raw.append((pi, sp))
    maps = font_maps([sp for _, sp in raw])
    sym = symbol_fonts([sp for _, sp in raw])
    rows = []
    for pi, sp in raw:
        sp = [{**s, 'text': symbol_text(s['text'], sym[s['font']]) if s['font'] in sym
               else decode_with(s['text'], maps.get(s['font']))} for s in sp]
        t = line_text(sp)
        if any(s['font'] in maps and maps[s['font']][1] for s in sp):  # the fully shifted face has no sentence capitals
            t = re.sub(r'([.?!]\s+)([a-z])', lambda m: m.group(1) + m.group(2).upper(), t)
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
    for r in rows:
        if r['chapter_id'] == 'che11-ch08':  # the fully shifted face
            # sulphur drawn alone looks like the orbital letter: 'Na2s' = 'Na2S', '2Na + s' = '2Na + S'
            r['text'] = re.sub(r'(?<=[A-Z][a-z]\d)s\b|(?<=[+,] )s(?= (?:→|\+|and\b|Na))', 'S', r['text'])
    with open(out, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print('sections', len(rows), 'chapters', len({r['chapter_id'] for r in rows}), 'words', sum(r['words'] for r in rows))


if __name__ == '__main__':
    main(*sys.argv[1:3])
