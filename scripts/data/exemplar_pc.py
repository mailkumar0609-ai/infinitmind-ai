"""NCERT Exemplar Problems, Physics and Chemistry (Class XI and XII) -> single-correct MCQs with NCERT's own answers.

Input:  data/raw/exemplar/ official NCERT PDFs (ncert.nic.in/exemplar-problems.php, rule 6):
        Physics XI keep301-315 (+ answers keep316), Physics XII leep101-115 (+ answers leep117),
        Chemistry XI keep501-514, Chemistry XII leep501-516 (answers at the end of each unit).
Output: data/processed/exemplar_questions_pc.jsonl, same row format as exemplar_questions.jsonl:
  {id, book_class, ex_chapter, chapter_id, in_syllabus, q_no, stem, options{A-D}, answer, needs_figure, ref, problems}

Only "MCQ I" / "Multiple Choice Questions (Type-I)" (one correct option, the NEET format) are taken; Type-II has
several correct options. Answers come only from NCERT's answer pages (rule 5). Exemplar follows the OLD chapter
list; EX_TO_CHAPTER maps it to today's chapter ids, removed chapters get their x-ids and in_syllabus = false.

Formulas: PDF text loses superscripts, subscripts and symbol fonts (CLAUDE.md rule 1, damaged formulas stay out).
Every line is read with its fonts; a question with any raised/lowered text, a symbol or math font, or a stray
one-character line is marked "formula layout" and left out, so only questions whose text came out exactly go live.

usage: python3 scripts/data/exemplar_pc.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exemplar import FIGURE, clean  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "exemplar"
OUT = ROOT / "data" / "processed" / "exemplar_questions_pc.jsonl"
LABELS = ["A", "B", "C", "D"]
ROMAN = ["i", "ii", "iii", "iv"]

# (subject, class): (chapter file pattern, answers file or None, {exemplar chapter: chapter id})
BOOKS = {
    ("physics", 11): ("keep3{:02d}.pdf", "keep316.pdf", {
        1: "phy11-x01", 2: "phy11-ch01", 3: "phy11-ch02", 4: "phy11-ch03", 5: "phy11-ch04", 6: "phy11-ch05",
        7: "phy11-ch06", 8: "phy11-ch07", 9: "phy11-ch08", 10: "phy11-ch09", 11: "phy11-ch10", 12: "phy11-ch11",
        13: "phy11-ch12", 14: "phy11-ch13", 15: "phy11-ch14"}),
    ("physics", 12): ("leep1{:02d}.pdf", "leep117.pdf", {
        1: "phy12-ch01", 2: "phy12-ch02", 3: "phy12-ch03", 4: "phy12-ch04", 5: "phy12-ch05", 6: "phy12-ch06",
        7: "phy12-ch07", 8: "phy12-ch08", 9: "phy12-ch09", 10: "phy12-ch10", 11: "phy12-ch11", 12: "phy12-ch12",
        13: "phy12-ch13", 14: "phy12-ch14", 15: "phy12-x15"}),
    ("chemistry", 11): ("keep5{:02d}.pdf", None, {
        1: "che11-ch01", 2: "che11-ch02", 3: "che11-ch03", 4: "che11-ch04", 5: "che11-x05", 6: "che11-ch05",
        7: "che11-ch06", 8: "che11-ch07", 9: "che11-x09", 10: "che11-x10", 11: "che11-x11", 12: "che11-ch08",
        13: "che11-ch09", 14: "che11-x14"}),
    ("chemistry", 12): ("leep5{:02d}.pdf", None, {
        1: "che12-x01", 2: "che12-ch01", 3: "che12-ch02", 4: "che12-ch03", 5: "che12-x05", 6: "che12-x06",
        7: "che12-x07", 8: "che12-ch04", 9: "che12-ch05", 10: "che12-ch06", 11: "che12-ch07", 12: "che12-ch08",
        13: "che12-ch09", 14: "che12-ch10", 15: "che12-x15", 16: "che12-x16"}),
}
# chapters that are NEET syllabus although not in today's NCERT book (curriculum_pc.json)
NEET_X = {"che11-x11", "che12-x07"}

MATH_FONT = re.compile(r"symbol|math|mt ?extra|cmsy|cmmi|cmex|euclid|wingding", re.I)
PH_START, PH_END = re.compile(r"^MCQ\s*I$"), re.compile(r"^(MCQ\s*II|VSA|SA|LA)\b")
CH_START, CH_END = re.compile(r"Multiple\s+Choice\s+Questions\s*\(Type-I\)", re.I), re.compile(r"Multiple\s+Choice\s+Questions\s*\(Type-II\)|Short\s+Answer", re.I)


def lines_of(path: Path) -> list[tuple[str, bool]]:
    """(text, math?) per printed line, in reading order, without rotated text, running headers/footers and page numbers."""
    import pymupdf  # noqa: PLC0415

    out: list[tuple[str, bool]] = []
    with pymupdf.open(path) as doc:
        for page in doc:
            h = page.rect.height
            d = page.get_text("dict", sort=True)
            seen = Counter("".join(sp["text"] for sp in l["spans"]).strip() for b in d["blocks"] for l in b.get("lines", []))
            sizes = [s["size"] for b in d["blocks"] for l in b.get("lines", []) for s in l["spans"] if s["text"].strip()]
            body = sorted(sizes)[len(sizes) // 2] if sizes else 10
            for b in d["blocks"]:
                for l in b.get("lines", []):
                    if abs(l["dir"][1]) > 0.01:  # rotated side tabs
                        continue
                    y0, y1 = l["bbox"][1], l["bbox"][3]
                    if y1 < 0.06 * h or y0 > 0.94 * h:
                        continue
                    spans = [s for s in l["spans"] if s["text"].strip()]
                    if not spans:
                        continue
                    text = "".join(s["text"] for s in l["spans"]).strip()
                    if (seen[text] >= 3 and re.fullmatch(r"[A-Z0-9 ]+", text)) or re.fullmatch(r"Unit\s*\d*", text):  # decorative running title, repeated
                        continue
                    math = any((s["flags"] & 1) or MATH_FONT.search(s["font"]) or s["size"] < 0.8 * body for s in spans)
                    out.append((text, math))
    return out


def split_options(text: str, roman: bool) -> list[str]:
    """A line holding several options in order ("(a) 45° (b) 90°") becomes one line per option."""
    pat = r"\((iv|i{1,3})\)" if roman else r"\(([a-d])\)"
    marks = list(re.finditer(pat, text))
    want = ROMAN if roman else ["a", "b", "c", "d"]
    labels = [m.group(1) for m in marks]
    in_order = len(labels) >= 2 and labels == want[want.index(labels[0]): want.index(labels[0]) + len(labels)]
    if in_order:
        parts = [text[: marks[0].start()].strip()] if marks[0].start() > 0 else []
        parts += [text[m.start(): (marks[i + 1].start() if i + 1 < len(marks) else len(text))].strip() for i, m in enumerate(marks)]
        return [p for p in parts if p]
    return [text]


def parse_mcqs(lines: list[tuple[str, bool]], subject: str, ex_ch: int) -> list[dict]:
    """Type-I MCQs of one chapter: [{q_no, stem, options{A-D}, math}] in order."""
    roman = subject == "chemistry"
    start, end = (CH_START, CH_END) if roman else (PH_START, PH_END)
    i0 = next((i for i, (t, _) in enumerate(lines) if start.search(t)), None)
    if i0 is None:
        return []
    qre = re.compile(r"^(\d{1,2})\.\s*(.*)$") if roman else re.compile(rf"^{ex_ch}\.(\d{{1,2}})\s*(.*)$")
    ore = re.compile(r"^\((iv|i{1,3})\)\s*(.*)$") if roman else re.compile(r"^\(([a-d])\)\s*(.*)$")
    want = ROMAN if roman else ["a", "b", "c", "d"]
    out: list[dict] = []
    cur = None
    part = None
    for text, math in lines[i0 + 1:]:
        if end.search(text) or start.search(text):  # Type-II, or the unit's answer pages
            break
        if re.fullmatch(r"\d{4}-\d{2}|\d{1,3}|Exemplar Problems.*|Unit\s*\d*|Chapter.*", text, re.I) and not (cur and part in LABELS and not cur["options"][part]):
            continue
        for piece in split_options(text, roman):
            q = qre.match(piece)
            if q and int(q.group(1)) == (cur["q_no"] if cur else (out[-1]["q_no"] if out else 0)) + 1:
                if cur:
                    out.append(cur)
                cur = {"q_no": int(q.group(1)), "stem": q.group(2), "options": {}, "math": math, "stray": False}
                part = "stem"
                continue
            o = ore.match(piece)
            if cur is not None and o and want.index(o.group(1)) == len(cur["options"]):
                part = LABELS[len(cur["options"])]
                cur["options"][part] = o.group(2)
                cur["math"] |= math
                continue
            if cur is None:
                continue
            cur["math"] |= math
            if len(piece.strip()) <= 2 and not re.fullmatch(r"\d+", piece.strip()):
                cur["stray"] = True  # a lone symbol or letter: a formula broken across lines
            if part == "stem":
                cur["stem"] += " " + piece
            else:
                cur["options"][part] += " " + piece
    if cur:
        out.append(cur)
    for x in out:
        x["stem"] = clean(x["stem"])
        x["options"] = {k: clean(v) for k, v in x["options"].items()}
    return out


def parse_answers_physics(text: str) -> dict[int, dict[int, str]]:
    """{chapter: {q: 'A'..'D'}} for single answers only ("4.1 (b)"); several letters = a Type-II question."""
    flat = re.sub(r"\s+", " ", text)
    out: dict[int, dict[int, str]] = {}
    for ch, q, a in re.findall(r"(?<![\d.])(\d{1,2})\.(\d{1,2}) \(([a-d])\)(?![,]| ?,| and)", flat):
        out.setdefault(int(ch), {}).setdefault(int(q), a.upper())
    return out


def parse_answers_chemistry(lines: list[tuple[str, bool]]) -> dict[int, str]:
    """{q: 'A'..'D'} from the unit's own answer pages (the second Type-I heading)."""
    heads = [i for i, (t, _) in enumerate(lines) if CH_START.search(t)]
    if len(heads) < 2:
        return {}
    flat = []
    for t, _ in lines[heads[1] + 1:]:
        if CH_END.search(t):
            break
        flat.append(t)
    out = {}
    for q, a in re.findall(r"(\d{1,2})\.\s*\((iv|i{1,3})\)(?!\s*,)", " ".join(flat)):
        out.setdefault(int(q), LABELS[ROMAN.index(a)])
    return out


def problems_of(q: dict, answer: str | None) -> list[str]:
    p = []
    opts = q["options"]
    if len(opts) != 4 or any(not opts.get(k) for k in LABELS):
        p.append("options did not parse")
    elif len({o.strip() for o in opts.values()}) < 4:
        p.append("two options are the same")
    if len(q["stem"]) < 10:
        p.append("stem too short")
    if answer is None:
        p.append("no official answer")
    if FIGURE.search(q["stem"]) or re.search(r"\b(graph|circuit shown|as shown)\b", q["stem"], re.I):
        p.append("needs a figure")
    if q["math"] or q["stray"]:
        p.append("formula layout")
    return p


def build() -> list[dict]:
    rows = []
    for (subject, cls), (pat, ans_file, chapters) in BOOKS.items():
        ph_key = {}
        if ans_file:
            import pymupdf  # noqa: PLC0415

            with pymupdf.open(RAW / ans_file) as d:
                ph_key = parse_answers_physics("\n".join(p.get_text() for p in d))
        for ex_ch, chapter_id in chapters.items():
            path = RAW / pat.format(ex_ch)
            if not path.exists():
                continue
            lines = lines_of(path)
            qs = parse_mcqs(lines, subject, ex_ch)
            key = ph_key.get(ex_ch, {}) if subject == "physics" else parse_answers_chemistry(lines)
            for q in qs:
                a = key.get(q["q_no"])
                probs = problems_of(q, a)
                book = "Physics" if subject == "physics" else "Chemistry"
                num = f"Chapter {ex_ch}, MCQ {ex_ch}.{q['q_no']}" if subject == "physics" else f"Unit {ex_ch}, MCQ {q['q_no']}"
                rows.append({
                    "id": f"ex{subject[:3]}{cls}-c{ex_ch:02d}-q{q['q_no']:02d}",
                    "book_class": cls,
                    "ex_chapter": ex_ch,
                    "chapter_id": chapter_id,
                    "in_syllabus": "-x" not in chapter_id or chapter_id in NEET_X,
                    "q_no": q["q_no"],
                    "stem": q["stem"],
                    "options": q["options"],
                    "answer": a,
                    "needs_figure": "needs a figure" in probs,
                    "ref": f"NCERT Exemplar Problems {book} Class {'XI' if cls == 11 else 'XII'}, {num}",
                    "problems": probs,
                })
    return rows


def main() -> int:
    rows = build()
    with open(OUT, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    ok = [r for r in rows if r["in_syllabus"] and not r["problems"]]
    print(json.dumps({"questions": len(rows), "in_syllabus": sum(r["in_syllabus"] for r in rows), "usable": len(ok),
                      "by_subject": Counter(r["id"][2:5] for r in ok),
                      "problems": Counter(p for r in rows if r["in_syllabus"] for p in r["problems"])}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
