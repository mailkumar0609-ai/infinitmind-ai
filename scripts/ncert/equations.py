"""Numbered NCERT equations as images: every display equation tagged "(12.6)" at the right of its column is cropped
from the page and saved as a sharp WebP, with the text the PDF extraction made of it (for finding it in a line).
Text extraction flattens fractions, roots and powers, so the reader shows the image in place of that text.

usage: python3 scripts/ncert/equations.py PDF_DIR --img public/ncert-eq --out data/processed/ncert_equations.json
"""
from __future__ import annotations

import io
import json
import re
import sys
from pathlib import Path

import pymupdf
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from furniture import chapter_id, norm  # noqa: E402

TAG = re.compile(r"^\((\d{1,2}\.\d{1,3}(?:\s?\([a-z]\)|[a-z])?)\)$")
ZOOM = 2.5


WORD = re.compile(r"^[A-Za-z][a-z]{2,}[,.;:]?$")


MATH = re.compile(r"[=<>+−\-×÷/∝≈∑∫√^]")


def prose(t: str) -> bool:
    """Not part of an equation: sentence text, or a short lead-in like "pH then", "given by:" (words, no maths)."""
    words = t.split()
    real = sum(1 for w in words if WORD.match(w))
    if real >= 4 or (len(words) >= 3 and real / len(words) >= 0.6 and real >= 3):
        return True
    return not MATH.search(t) and real >= 1


def drop_slivers(im: Image.Image) -> Image.Image:
    """Removes thin bands of ink at the very top/bottom: slices of the neighbouring text line, not the equation."""
    px = im.load()
    ink = [any(px[x, y] < 140 for x in range(im.width)) for y in range(im.height)]
    bands, y = [], 0
    while y < im.height:
        if ink[y]:
            start = y
            while y < im.height and ink[y]:
                y += 1
            bands.append((start, y))
        y += 1
    if len(bands) < 2:
        return im
    tall = max(b - a for a, b in bands)
    top, bot = 0, im.height
    if bands[0][0] <= 8 and bands[0][1] - bands[0][0] < 0.35 * tall:
        top = bands[1][0] - 4
    if bands[-1][1] >= im.height - 8 and bands[-1][1] - bands[-1][0] < 0.35 * tall:
        bot = bands[-2][1] + 4
    return im.crop((0, max(0, top), im.width, min(im.height, bot)))


def lines_of(page):
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            t = norm(" ".join(s["text"] for s in l["spans"]))
            if t:
                out.append((pymupdf.Rect(l["bbox"]), t))
    return out


def equations(pdf: Path, img_dir: Path, cid: str) -> dict[str, dict]:
    doc = pymupdf.open(pdf)
    found: dict[str, dict] = {}
    for page in doc:
        ls = lines_of(page)
        for r, t in ls:
            m = TAG.match(t)
            if not m or m.group(1) in found:
                continue
            tag = m.group(1).replace(" ", "")
            # only a tag standing alone at the right of its line counts (otherwise the layout is not clear: skip)
            same_row = [(rr, tt) for rr, tt in ls if rr is not r and abs(rr.y0 - r.y0) < 4 and rr.x0 > r.x1]
            if same_row:
                continue
            col = [(rr, tt) for rr, tt in ls if rr is not r and rr.x1 <= r.x1 + 3 and rr.x0 >= r.x1 - 270]
            # rows that belong to OTHER numbered equations are never pulled into this one
            other = [rr for rr, tt in col if TAG.match(tt)]
            col = [(rr, tt) for rr, tt in col if not TAG.match(tt) and not any(abs((rr.y0 + rr.y1) / 2 - (o.y0 + o.y1) / 2) < 4 for o in other)]
            # equation lines: near the tag, not prose; grow up/down through such lines with small gaps
            eq = [rr for rr, tt in col if abs((rr.y0 + rr.y1) / 2 - (r.y0 + r.y1) / 2) < 6 and not prose(tt)]
            if not eq:
                continue
            box = pymupdf.Rect(eq[0])
            for e in eq[1:]:
                box |= e
            for _ in range(8):
                grow = [rr for rr, tt in col if not prose(tt) and rr not in eq and rr.y1 >= box.y0 - 7 and rr.y0 <= box.y1 + 7 and rr.x1 > box.x0 - 40]
                if not grow:
                    break
                for g in grow:
                    eq.append(g)
                    box |= g
            if box.height > 140:
                continue
            region = pymupdf.Rect(box.x0 - 2, box.y0 - 1, (r.x1 + 2) if box.x1 > r.x0 - 6 else box.x1 + 3, box.y1 + 1)
            if region.height < 6 or region.width < 15:
                continue
            text = norm(" ".join(tt for rr, tt in sorted(((rr, tt) for rr, tt in col if rr in eq), key=lambda x: (round(x[0].y0), x[0].x0))))
            pix = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=region)
            im = Image.open(io.BytesIO(pix.tobytes("png"))).convert("L")
            bbox = Image.eval(im, lambda v: 255 - v).point(lambda v: 255 if v > 40 else 0).getbbox()
            if not bbox:
                continue
            im = im.crop((max(0, bbox[0] - 6), max(0, bbox[1] - 6), min(im.width, bbox[2] + 6), min(im.height, bbox[3] + 6)))
            im = drop_slivers(im)
            im = im.point(lambda v: 255 if v > 185 else v)  # the faint grey "ncert" watermark goes; text stays black
            out = img_dir / cid / f"{tag}.webp"
            out.parent.mkdir(parents=True, exist_ok=True)
            im.save(out, "WEBP", quality=80, method=6)
            found[tag] = {"text": text, "w": im.width, "h": im.height}
    return found


def main() -> None:
    a = sys.argv[1:]
    img = Path(a[a.index("--img") + 1])
    out = Path(a[a.index("--out") + 1])
    src = Path(a[0])
    result: dict[str, dict] = {}
    for pdf in sorted(src.glob("*.pdf")):
        cid = chapter_id(pdf.name)
        if cid and cid[:3] in ("phy", "che"):
            result[cid] = equations(pdf, img, cid)
    out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: len(v) for k, v in result.items()}))


if __name__ == "__main__":
    main()
