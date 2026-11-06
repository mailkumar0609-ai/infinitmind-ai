"""Original Biology diagram questions from NCERT figures, in the NEET style ("identify the parts labelled A–D").

The figure is cut from the NCERT PDF exactly as scripts/ncert/figures.py does. Its label texts (real PDF text, with
their positions) are painted out, and four of them get the letters A, B, C, D in the same place, so each leader line
still points to the same part. The answer key is therefore NCERT's own labelling, read from the PDF: never guessed
and never written by an AI (CLAUDE.md rule 5). Each question is saved as a DRAFT; it goes live only after the
server's image checks pass (src/lib/agents/diagramGate.ts, rule 4). The server adds new ones from
src/data/ncertDiagramQuestions.json by itself (src/lib/agent/diagramServer.ts).

Two kinds, alternating per label set:
  match   "Identify the parts labelled A, B, C and D": four rows of A–D names, three of them the real names swapped
  single  "Identify the part labelled C": four names from the same figure

usage: python3 scripts/ncert/diagram_questions.py PDF_DIR... --img public/ncert-dq --out data/processed/ncert_diagram_questions.jsonl
"""
from __future__ import annotations

import hashlib
import io
import subprocess
import json
import re
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from figures import CAP, MAX_W, ZOOM, body_lines, body_size, elements, figure_box, labels, trim  # noqa: E402
from furniture import chapter_id, norm  # noqa: E402

LETTERS = "ABCD"
TERM = re.compile(r"^[A-Za-z][A-Za-z\-’'/ ]{2,34}$")
NOT_LABEL = {"figure", "fig", "diagrammatic", "representation", "showing", "and", "the", "of", "in", "with", "days", "day", "time", "week", "weeks", "level", "levels", "concentration"}
MAX_SETS = 2
MIN_GAP = 1.6
# a structure drawing (many shapes or a photo), not a flow chart whose boxes ARE the labels
MIN_SHAPES = 25
OCR_SURE = 80
# a word read with less confidence than this is probably shading, not a label: left as drawn
OCR_HIDE = 60
CLASS = {"bio11": "11", "bio12": "12"}


# ── pure helpers (tested in test_diagram_questions.py) ─────────────────────────────────────────────────────────────
def merge_lines(lines: list[tuple[str, tuple[float, float, float, float]]]) -> list[tuple[str, tuple[float, float, float, float]]]:
    """Joins a label printed on two lines ("Inner" / "membrane") into one: the second starts right under the first."""
    out: list[list] = []
    for text, (x0, y0, x1, y1) in sorted(lines, key=lambda l: (l[1][1], l[1][0])):
        h = y1 - y0
        for o in out:
            ox0, oy0, ox1, oy1 = o[1]
            if 0 <= y0 - oy1 < 0.6 * h and min(x1, ox1) - max(x0, ox0) > 0.3 * min(x1 - x0, ox1 - ox0):
                joined = o[0][:-1] + text if o[0].endswith("-") else f"{o[0]} {text}"
                o[0], o[1] = norm(joined), (min(x0, ox0), oy0, max(x1, ox1), y1)
                break
        else:
            out.append([norm(text), (x0, y0, x1, y1)])
    return [(t, tuple(b)) for t, b in out]


def is_term(text: str) -> bool:
    """A label naming a part: words only (no numbers, units, panel marks like "(a)"), at most four words."""
    words = text.split()
    # NCERT labels start with a capital; a lowercase start is a fragment of a longer label ("membrane", "that has");
    # several words in capitals are a title inside the figure ("CITRIC ACID CYCLE"), not a part
    if not text[:1].isupper() or (len(words) > 1 and text.isupper()):
        return False
    return bool(TERM.match(text)) and len(words) <= 4 and text.lower() not in NOT_LABEL and sum(c.isalpha() for c in text) >= 4


def has_letter_marks(texts: list[str]) -> bool:
    """The figure already uses letters as labels (A, B, (a) …): our letters would clash, so it is skipped."""
    return any(re.fullmatch(r"\(?[A-Da-d]\)?\.?", t.strip()) for t in texts)


def pick_sets(terms: list[tuple[str, tuple[float, float, float, float]]], max_sets: int = MAX_SETS) -> list[list[tuple[str, tuple]]]:
    """Up to `max_sets` disjoint sets of four labels, spread across the figure (top-to-bottom, left-to-right order)."""
    seen: dict[str, int] = {}
    for t, _ in terms:
        seen[t.lower()] = seen.get(t.lower(), 0) + 1
    stem = lambda t: re.sub(r"(es|s)$", "", t.lower())  # noqa: E731
    stems: dict[str, int] = {}
    for t, _ in terms:
        stems[stem(t)] = stems.get(stem(t), 0) + 1
    # a name printed twice ("Cotyledon" / "Cotyledons") is ambiguous: neither is used
    unique = [x for x in terms if seen[x[0].lower()] == 1 and stems[stem(x[0])] == 1]
    unique.sort(key=lambda x: (round(x[1][1] / 40), x[1][0]))
    # letters must stand apart: centres at least MIN_GAP line heights from every other label (else "C" and "D" touch)
    def centre(b):
        return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)

    def apart(a, b) -> bool:
        (ax, ay), (bx, by) = centre(a[1]), centre(b[1])
        h = max(a[1][3] - a[1][1], b[1][3] - b[1][1], 1)
        return abs(ay - by) >= MIN_GAP * h or abs(ax - bx) >= max(a[1][2] - a[1][0], b[1][2] - b[1][0])

    free = [x for x in unique if all(apart(x, y) for y in terms if y is not x)]
    sets = []
    for i in range(max_sets):
        chunk = free[i::max_sets] if len(free) >= 4 * max_sets else (free if i == 0 else [])
        if len(chunk) >= 4:
            step = len(chunk) / 4
            sets.append([chunk[int(k * step)] for k in range(4)])
    return sets


def usable(names: list[str]) -> bool:
    """A finished label set: every name a term and no two names the same word in singular and plural."""
    st = [re.sub(r"(es|s)$", "", n.lower()) for n in names]
    return all(is_term(n) for n in names) and len(set(st)) == len(st)


def seed(*parts: str) -> int:
    return int(hashlib.sha1("|".join(parts).encode()).hexdigest()[:8], 16)


def match_options(names: list[str], s: int) -> tuple[list[str], str]:
    """Four "A – x, B – y, …" rows: the true one and three swaps of it; shuffled by the seed. Returns (rows, key)."""
    true = list(names)
    variants = [true, [true[1], true[0], true[3], true[2]], [true[2], true[3], true[0], true[1]], [true[0], true[2], true[3], true[1]]]
    rows = [", ".join(f"{LETTERS[i]} – {n}" for i, n in enumerate(v)) for v in variants]
    order = sorted(range(4), key=lambda i: seed(str(s), str(i)))
    shuffled = [rows[i] for i in order]
    return shuffled, LETTERS[order.index(0)]


def single_options(names: list[str], asked: int, s: int) -> tuple[list[str], str]:
    order = sorted(range(4), key=lambda i: seed(str(s), "s", str(i)))
    return [names[i] for i in order], LETTERS[order.index(asked)]


def ocr_lines(tsv: str, min_conf: float) -> list[tuple[str, tuple[float, float, float, float], float]]:
    """Tesseract TSV → text lines with pixel boxes and the lowest word confidence in the line."""
    lines: dict[tuple, list] = {}
    for row in tsv.splitlines()[1:]:
        c = row.split("\t")
        if len(c) < 12 or not c[11].strip():
            continue
        conf = float(c[10])
        if conf < 0:
            continue
        k = (c[2], c[3], c[4])
        x, y, w, h = map(float, c[6:10])
        lines.setdefault(k, []).append((c[11].strip(), x, y, x + w, y + h, conf))
    out = []
    for ws in lines.values():
        ws.sort(key=lambda w: w[1])
        text = norm(" ".join(w[0] for w in ws))
        conf = min(w[5] for w in ws)
        if conf >= min_conf:
            out.append((text, (min(w[1] for w in ws), min(w[2] for w in ws), max(w[3] for w in ws), max(w[4] for w in ws)), conf))
    return out


def in_chapter(term: str, chapter_text: str) -> bool:
    """An OCR'd label is trusted only if NCERT's own chapter text uses the same words (catches misreads)."""
    return re.search(r"(?<![a-z])" + re.escape(re.sub(r"\s+", " ", term.lower())) + r"(?![a-z])", chapter_text) is not None


OCR_ZOOM = 3.0


def ocr_labels(page: pymupdf.Page, box: pymupdf.Rect) -> list[tuple[str, tuple[float, float, float, float], float]]:
    """Labels printed inside a picture (no PDF text): read by tesseract, boxes returned in PDF coordinates."""
    pix = page.get_pixmap(matrix=pymupdf.Matrix(OCR_ZOOM, OCR_ZOOM), clip=box)
    try:
        tsv = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "11", "tsv"], input=pix.tobytes("png"), capture_output=True, timeout=60).stdout.decode("utf-8", "ignore")
    except (OSError, subprocess.TimeoutExpired):
        return []
    return [(t, (box.x0 + b[0] / OCR_ZOOM, box.y0 + b[1] / OCR_ZOOM, box.x0 + b[2] / OCR_ZOOM, box.y0 + b[3] / OCR_ZOOM), c) for t, b, c in ocr_lines(tsv, 30)]


# ── PDF work ───────────────────────────────────────────────────────────────────────────────────────────────────────
def font(size: int):
    for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"):
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def render(page: pymupdf.Page, box: pymupdf.Rect, hide: list[tuple], letter: list[tuple], out: Path) -> tuple[int, int]:
    """The figure with every label painted out and the chosen ones lettered A–D in place."""
    pix = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=box)
    im = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
    d = ImageDraw.Draw(im)
    sx = lambda x: (x - box.x0) * ZOOM  # noqa: E731
    sy = lambda y: (y - box.y0) * ZOOM  # noqa: E731
    for _, (x0, y0, x1, y1) in hide:
        d.rectangle([sx(x0) - 2, sy(y0) - 1, sx(x1) + 2, sy(y1) + 1], fill="white")
    f = font(max(18, int(11 * ZOOM)))
    for i, (_, (x0, y0, x1, y1)) in enumerate(letter):
        cx, cy = (sx(x0) + sx(x1)) / 2, (sy(y0) + sy(y1)) / 2
        d.text((cx, cy), LETTERS[i], fill="black", font=f, anchor="mm")
    if im.width > MAX_W:
        im = im.resize((MAX_W, round(im.height * MAX_W / im.width)), Image.LANCZOS)
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, "WEBP", quality=80, method=6)
    return im.width, im.height


def questions(pdf: Path, img_dir: Path, cid: str) -> list[dict]:
    doc = pymupdf.open(pdf)
    body = body_size(doc)
    chapter_text = re.sub(r"\s+", " ", " ".join(p.get_text() for p in doc).lower())
    done: set[str] = set()
    out: list[dict] = []
    for page in doc:
        blockers = body_lines(page, body)
        draws = elements(page, blockers)
        els = draws + [r for r in labels(page) if not any(r.intersects(t) for t in blockers)]
        for b in page.get_text("blocks"):
            text = norm(b[4])
            m = CAP.match(text)
            if not m or m.group(1).lower() in done:
                continue
            cap = pymupdf.Rect(b[:4])
            box = figure_box(cap, els, page)
            if not box:
                continue
            box = trim(box, cap, blockers)
            inside = [d for d in draws if box.contains(d)]
            photo = any(box.intersects(pymupdf.Rect(i["bbox"])) for i in page.get_image_info())
            if len(inside) < 3 or (len(inside) < MIN_SHAPES and not photo):
                continue
            art = pymupdf.Rect(inside[0])
            for d in inside[1:]:
                art |= d
            box = pymupdf.Rect(max(box.x0, art.x0 - 60), max(box.y0, art.y0 - 14), min(box.x1, art.x1 + 60), min(box.y1, art.y1 + 14))
            num = m.group(1).lower()
            done.add(num)
            touching = [
                ("".join(sp["text"] for sp in l["spans"]).strip(), tuple(l["bbox"]))
                for blk in page.get_text("dict")["blocks"]
                for l in blk.get("lines", [])
                if box.intersects(pymupdf.Rect(l["bbox"])) and "".join(sp["text"] for sp in l["spans"]).strip()
            ]
            touching = [r for r in touching if not CAP.match(r[0])]
            if has_letter_marks([t for t, _ in touching]) or (not touching and not photo):
                continue
            # every label touching the crop is painted out (one cut by the edge would still give a name away);
            # only labels wholly inside can be lettered
            merged = merge_lines(touching)
            terms = [x for x in merge_lines([r for r in touching if box.contains(pymupdf.Rect(r[1]))]) if is_term(x[0])]
            if len(terms) < 4 and photo:
                # labels drawn into the picture itself: OCR; hide everything read, letter only confident words
                # that NCERT's chapter text also uses
                read = ocr_labels(page, box)
                if has_letter_marks([t for t, _, _ in read]):
                    continue
                merged = merge_lines(touching + [(t, b) for t, b, c in read if c >= OCR_HIDE and sum(ch.isalpha() for ch in t) >= 3])
                sure = [(t, b) for t, b, c in read if c >= OCR_SURE]
                terms = [x for x in merge_lines(sure) if is_term(x[0]) and in_chapter(x[0], chapter_text)]
            caption = norm(re.sub(r"^Fig(?:ure|\.)\s*\d+\.\d+[a-z]?\s*[:.]?\s*", "", text, flags=re.I))[:160]
            for k, chosen in enumerate([c for c in pick_sets(terms) if usable([t for t, _ in c])]):
                qid = f"ncertfig-{cid}-{num}-{k + 1}"
                names = [t for t, _ in chosen]
                w, h = render(page, box, merged, chosen, img_dir / f"{qid}.webp")
                s = seed(qid)
                if k % 2 == 0:
                    opts, key = match_options(names, s)
                    stem_en = f"Identify the parts labelled A, B, C and D in the given figure ({caption})."
                    stem_hi = f"दिए गए चित्र ({caption}) में A, B, C और D से चिह्नित भागों को पहचानिए।"
                else:
                    asked = s % 4
                    opts, key = single_options(names, asked, s)
                    stem_en = f"In the given figure ({caption}), the part labelled {LETTERS[asked]} is"
                    stem_hi = f"दिए गए चित्र ({caption}) में {LETTERS[asked]} से चिह्नित भाग है"
                out.append({
                    "id": qid,
                    "chapter_id": cid,
                    "subject": "botany_or_zoology",
                    "figure": num,
                    "caption": caption,
                    "kind": "match" if k % 2 == 0 else "single",
                    "stem_en": stem_en,
                    "stem_hi": stem_hi,
                    "options": dict(zip(LETTERS, opts)),
                    "answer": key,
                    "labels": dict(zip(LETTERS, names)),
                    "diagram_path": f"ncert-dq/{qid}.webp",
                    "ncert_ref": f"NCERT Biology Class {CLASS[cid.split('-')[0]]}, chapter {int(cid.split('ch')[1])}, Figure {m.group(1)}",
                    "w": w,
                    "h": h,
                })
    return out


def main() -> None:
    a = sys.argv[1:]
    img = Path(a[a.index("--img") + 1])
    out = Path(a[a.index("--out") + 1])
    dirs = [Path(x) for x in a if not x.startswith("--") and Path(x) not in (img, out)]
    rows: list[dict] = []
    for d in dirs:
        for pdf in sorted(d.glob("*.pdf")):
            cid = chapter_id(pdf.name)
            if cid and cid.startswith("bio"):
                rows += questions(pdf, img, cid)
    out.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    # the server loads new questions from this copy as drafts (src/lib/agent/diagramServer.ts); it is bundled with the
    # server code, never served publicly (it holds the keys)
    keep = ["id", "chapter_id", "stem_en", "stem_hi", "options", "answer", "labels", "diagram_path", "ncert_ref", "caption"]
    Path("src/data/ncertDiagramQuestions.json").write_text(json.dumps([{k: r[k] for k in keep} for r in rows], ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"questions": len(rows), "figures": len({(r["chapter_id"], r["figure"]) for r in rows})}))


if __name__ == "__main__":
    main()
