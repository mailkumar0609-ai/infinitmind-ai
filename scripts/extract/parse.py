"""Parse Biology questions from year-wise NEET/AIPMT solution PDFs (text already extracted to txt/<year>.txt).

Keeps only question stem, 4 options and the answer letter. Solution text is discarded.
"""
import json
import re
import sys

L = "ABCD"

# year: (exam, paper, set_code, bio_start, bio_end, option_style, answer_pattern, source_note)
CFG = {
    2007: ("AIPMT", "prelims", None, 101, 200, "alpha", "endkey", "Answer from the solutions section of the source PDF (MyCollegeBag.in)"),
    2008: ("AIPMT", "prelims", None, 101, 200, "num", r"Sol\.?\s*Answer\s*\(([^)]*)\)", "Answer from the source PDF's solutions (MyCollegeBag.in)"),
    2009: ("AIPMT", "prelims", None, 51, 150, "num", r"CORRECT \(([^)]*)\)", "Answer printed in the source PDF (CBSE PM/PD 2009 solutions)"),
    2010: ("AIPMT", "prelims", None, 101, 200, "num", r"Sol\.?\s*Answer\s*\(([^)]*)\)", "Answer from the source PDF's hints & solutions"),
    2011: ("AIPMT", "prelims", None, 101, 200, "num", r"Sol\.?\s*Answer\s*\(([^)]*)\)", "Answer from the source PDF's hints & solutions"),
    2012: ("AIPMT", "prelims", "B", 51, 150, "num", r"Ans\s*\.?\s*[\[(]([^\])]*)[\])]", "Answer printed in the source PDF (booklet B)"),
    2013: ("NEET", "main", None, 91, 180, "num", r"Ans\s*\.?\s*[\[(]([^\])]*)[\])]", "Answer printed in the source PDF (coaching solutions)"),
    2014: ("AIPMT", "main", None, 91, 180, "num", r"Ans\s*\.?\s*[\[(]([^\])]*)[\])]", "Answer printed in the source PDF (coaching solutions)"),
    2015: ("AIPMT", "main", "A", 46, 135, "num", r"(?i)Answer\s*Key\s*:\s*\(([^)]*)\)", "Answer printed in the source PDF (code A solutions)"),
    2016: ("NEET", "phase1", "A", 91, 180, "num", r"Solution\s*:\s*\(([^)]*)\)", "Answer printed in the source PDF (Phase-1 code A-P-W solutions)"),
    2017: ("NEET", "main", "A", 91, 180, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code A answers & solutions)"),
    2018: ("NEET", "main", "AA", 91, 180, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code AA answers & solutions)"),
    2019: ("NEET", "main", "P1", 91, 180, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code P1 answers & solutions)"),
    2020: ("NEET", "main", "E1", 1, 90, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code E1 answers & solutions)"),
    2021: ("NEET", "main", "M1", 101, 200, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code M1 answers & solutions)"),
    2022: ("NEET", "main", "Q2", 101, 200, "num", r"(?m)^\s*Answer\s*\(([^)]*)\)", "Answer printed in the source PDF (code Q2 answers & solutions)"),
}

JUNK = re.compile(
    r"^(MyCollegeBag\.in.*|The Best Place for Free.*|Visit:MyCollegeBag\.in.*|Free Coaching for.*|llegeBag\.in.*|"
    r"Year question Paper.*|Page \d+|\d{1,3}|@@PAGE \d+|CBSE-2012 \(Pre\) (Biology|Physics|Chemistry)|"
    r"NEET \(UG\).*\(Code.*|.*ACHLA|.*SURYAA|.*KANHA|.*GAJAHA|.*HOLBA|SECTION-[AB]|Section-[AB]|"
    r"BIOLOGY|Biology|BOTANY|ZOOLOGY|Botany|Zoology|PHYSICS|CHEMISTRY|Physics|Chemistry|"
    r"Aakash.*|Corporate Office.*|.*CBSE-PMT - 2007.*|2007-\d+|.*MyColleg.*|.*The Best Place for Fre.*|.*Ph\.?\s*011.*|.*Fax.*011.*|\(\d+\)\s*$)$"
)


def clean_lines(text):
    out = []
    for ln in text.splitlines():
        s = ln.strip()
        if not s or JUNK.match(s):
            continue
        out.append(s)
    return "\n".join(out)


def qstart_re(n):
    return re.compile(rf"(?m)^\*?\s*(?:Q\s*\.?\s*)?{n}(?!\d)\s*[\.\)]?\s*(?=\S)")


def split_options(body, style):
    labels = ["1", "2", "3", "4"] if style == "num" else ["a", "b", "c", "d"]
    pos = []
    start = 0
    for lab in labels:
        m = re.compile(rf"\(\s*{lab}\s*\)").search(body, start)
        if not m:
            return None, None
        pos.append((m.start(), m.end()))
        start = m.end()
    stem = body[: pos[0][0]]
    opts = {}
    for i, lab in enumerate(L):
        end = pos[i + 1][0] if i < 3 else len(body)
        opts[lab] = body[pos[i][1]: end]
    return stem, opts


def tidy(s):
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\s*\n\s*", "\n", s).strip()
    # join wrapped lines unless the next line starts a list item / statement / column entry
    lines = s.split("\n")
    out = []
    for ln in lines:
        if out and not re.match(r"^(\([a-zA-Z0-9]{1,4}\)|[A-E]\.|[A-E]\s*[-–:]|Statement|Assertion|Reason|List|Column|Choose|Select|In the light|Identify the correct|[ivxIVX]+\.)", ln):
            out[-1] += " " + ln
        else:
            out.append(ln)
    return "\n".join(out).strip()


def parse_answer(raw):
    r = raw.strip().upper().replace(" ", "")
    m = {"1": "A", "2": "B", "3": "C", "4": "D", "A": "A", "B": "B", "C": "C", "D": "D"}
    if r in m:
        return m[r], None
    if "BONUS" in r or "DROP" in r:
        return "BONUS", f"Source marks this question as bonus/dropped ({raw.strip()})"
    return None, f"Unclear answer in source: '{raw.strip()}'"


def parse_year(y):
    exam, paper, code, a, b, style, pat, note = CFG[y]
    text = clean_lines(open(f"/home/claude/pyq/txt2/{y}.txt", encoding="utf-8").read())
    recs, problems = [], []

    if pat == "endkey":
        # 2007: questions first, then a solutions section "N. (x) ..."; split at the start of solutions
        sol_start = [m.start() for m in re.finditer(r"(?m)^1\.\s*\([a-d]\)", text)]
        qpart, spart = text[: sol_start[-1]], text[sol_start[-1]:]
        key = {}
        for m in re.finditer(r"(?m)^(\d{1,3})\.\s*\(([a-d])\)", spart):
            key.setdefault(int(m.group(1)), m.group(2))
        cursor = qpart.find("\n", [m.start() for m in qstart_re(a).finditer(qpart)][-1] - 1) if False else 0
        starts = {}
        pos = 0
        for n in range(a, b + 2):
            ms = list(qstart_re(n).finditer(qpart, pos))
            if ms:
                starts[n] = ms[0]
                pos = ms[0].end()
        for n in range(a, b + 1):
            if n not in starts:
                problems.append((n, "question start not found")); continue
            end = starts[n + 1].start() if n + 1 in starts else len(qpart)
            body = qpart[starts[n].end(): end]
            stem, opts = split_options(body, style)
            ans = key.get(n)
            recs.append((n, stem, opts, (L["abcd".index(ans)] if ans else None), None if ans else "Answer not found in source"))
    else:
        rx = re.compile(pat)
        optre = re.compile(r"\(\s*1\s*\)" if style == "num" else r"\(\s*a\s*\)")
        starts = {}
        pos = 0
        for n in range(a, b + 2):
            for m in qstart_re(n).finditer(text, pos):
                nxt = text[m.end(): m.end() + 3000]
                o = optre.search(nxt)
                k = rx.search(nxt)
                # a real question start has its options before its answer marker
                nq = qstart_re(n + 1).search(nxt)
                if o and k and o.start() < k.start() and not (nq and nq.start() < o.start()):
                    starts[n] = m
                    pos = m.end()
                    break
                if n == b + 1:
                    break
        for n in range(a, b + 1):
            if n not in starts:
                problems.append((n, "question start not found")); continue
            nxt_start = min([starts[k].start() for k in starts if k > n] or [len(text)])
            seg = text[starts[n].end(): nxt_start]
            mk = rx.search(seg)
            if not mk:
                problems.append((n, "answer marker not found")); continue
            stem, opts = split_options(seg[: mk.start()], style)
            ans, why = parse_answer(mk.group(1))
            recs.append((n, stem, opts, ans, why))
    out = []
    for n, stem, opts, ans, why in recs:
        if stem is None or opts is None:
            problems.append((n, "options not found"))
            continue
        out.append({
            "year": y, "exam": exam, "paper": paper, "set_code": code, "q_no": n,
            "stem_en": tidy(stem), "options_en": {k: tidy(v) for k, v in opts.items()},
            "answer": ans, "answer_note": why, "answer_source": note,
        })
    return out, problems


if __name__ == "__main__":
    years = [int(x) for x in sys.argv[1:]] or sorted(CFG)
    allrecs = []
    for y in years:
        recs, probs = parse_year(y)
        got = {r["q_no"] for r in recs}
        exp = CFG[y][4] - CFG[y][3] + 1
        print(f"{y}: parsed {len(recs)}/{exp}; problems {len(probs)} {probs[:6]}")
        allrecs += recs
    json.dump(allrecs, open("/home/claude/pyq/parsed.json", "w"), ensure_ascii=False, indent=1)
