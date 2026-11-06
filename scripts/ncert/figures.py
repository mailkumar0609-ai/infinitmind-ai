"""NCERT figures as images: for each caption "Figure N.N …" the drawing and picture elements just above (or around)
it are grown into one cluster, labels inside it included, and the area is cropped from the page as WebP.

usage: python3 scripts/ncert/figures.py PDF_DIR... --img public/ncert-fig --out data/processed/ncert_figures.json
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

CAP = re.compile(r"^Fig(?:ure|\.)\s*(\d+\.\d+[a-z]?)\b", re.I)
ZOOM = 2.2
MAX_W = 900


def body_lines(page: pymupdf.Page, body: float) -> list[pymupdf.Rect]:
    """Lines of ordinary body text: a figure never grows over these (keeps crops off the text and the watermark)."""
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sizes = [s["size"] for s in l["spans"] if s["text"].strip()]
            text = "".join(s["text"] for s in l["spans"]).strip()
            if sizes and (len(text) > 40 or (abs(max(sizes) - body) < 0.4 and len(text) > 25)):
                r = pymupdf.Rect(l["bbox"])
                out.append(pymupdf.Rect(r.x0 + 2, r.y0 + 2, r.x1 - 2, r.y1 - 2))
    return out


def labels(page: pymupdf.Page) -> list[pymupdf.Rect]:
    """Short text lines (figure labels such as "Glomerulus", "300 mOsmolL⁻¹"): join a figure when next to it."""
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            text = "".join(s["text"] for s in l["spans"]).strip()
            if 0 < len(text) <= 30 and not re.match(r"^Fig(ure|\.)\s*\d", text):
                out.append(pymupdf.Rect(l["bbox"]))
    return out


def body_size(doc) -> float:
    import collections
    c: collections.Counter = collections.Counter()
    for page in doc:
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                for s in l["spans"]:
                    c[round(s["size"], 1)] += len(s["text"])
    return c.most_common(1)[0][0]


def elements(page: pymupdf.Page, text: list[pymupdf.Rect]) -> list[pymupdf.Rect]:
    area = page.rect.width * page.rect.height
    top, bottom = page.rect.height * 0.08, page.rect.height * 0.93  # header band and page number strip
    # the running head ("Physics", chapter name, page number) can sit lower: everything above it is page furniture
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            t = "".join(sp["text"] for sp in l["spans"]).strip()
            if l["bbox"][3] < page.rect.height * 0.16 and re.fullmatch(r"(Physics|Chemistry|Biology|PHYSICS|CHEMISTRY|BIOLOGY|\d{1,3})", t):
                top = max(top, l["bbox"][3] + 6)
    out = []
    # bounding boxes of every drawing command (light on memory, unlike get_drawings on heavy pages)
    for kind, bbox in page.get_bboxlog():
        if "path" not in kind and "image" not in kind:
            continue
        r = pymupdf.Rect(bbox) & page.rect
        if r.is_empty or r.width * r.height > 0.5 * area or (r.width < 0.5 and r.height < 0.5):
            continue
        if r.height < 1.5 and r.width > 0.6 * page.rect.width:
            continue
        if r.y0 > top and r.y1 < bottom and not any(r.intersects(t) for t in text):
            out.append(r)
    for i in page.get_image_info():
        r = pymupdf.Rect(i["bbox"]) & page.rect
        if not r.is_empty and r.width * r.height < 0.35 * area and r.y0 > top and r.y1 < bottom and not any(r.intersects(t) for t in text):
            out.append(r)
    return out


def trim(box: pymupdf.Rect, cap: pymupdf.Rect, blockers: list[pymupdf.Rect]) -> pymupdf.Rect:
    """Pulls the box back from any line of text inside it: text beside the figure (left/right) or above it."""
    for t in blockers:
        if not box.intersects(t):
            continue
        if t.x1 <= cap.x0 + 15:
            box.x0 = max(box.x0, t.x1 + 3)
        elif t.x0 >= cap.x1 - 15:
            box.x1 = min(box.x1, t.x0 - 3)
        elif t.y1 <= cap.y0:
            box.y0 = max(box.y0, t.y1 + 2)
    return box


def figure_box(cap: pymupdf.Rect, els: list[pymupdf.Rect], page: pymupdf.Page) -> pymupdf.Rect | None:
    # seeds: elements close above or beside the caption, overlapping it horizontally (with some slack)
    seed = [e for e in els if e.y1 <= cap.y0 + 4 and cap.y0 - e.y1 < 45 and e.x1 > cap.x0 - 80 and e.x0 < cap.x1 + 80]
    if not seed:
        seed = [e for e in els if abs((e.y0 + e.y1) / 2 - (cap.y0 + cap.y1) / 2) < 150 and (e.x1 < cap.x0 or e.x0 > cap.x1) and e.y1 > cap.y0 - 200]
    if not seed:
        return None
    box = pymupdf.Rect(seed[0])
    for e in seed[1:]:
        box |= e
    used = set(map(id, seed))
    for _ in range(60):
        grown = False
        for e in els:
            if id(e) in used:
                continue
            near = pymupdf.Rect(box.x0 - 14, box.y0 - 16, box.x1 + 14, box.y1 + 16)
            if near.intersects(e) and e.y0 < cap.y1:
                box |= e
                used.add(id(e))
                grown = True
        if not grown:
            break
    box &= page.rect
    if box.width < 40 or box.height < 30 or box.height > 0.8 * page.rect.height:
        return None
    return box


def figures(pdf: Path, img_dir: Path, cid: str) -> dict[str, dict]:
    doc = pymupdf.open(pdf)
    body = body_size(doc)
    found: dict[str, dict] = {}
    for page in doc:
        blockers = body_lines(page, body)
        draws = elements(page, blockers)
        els = draws + [r for r in labels(page) if not any(r.intersects(t) for t in blockers)]
        for b in page.get_text("blocks"):
            text = norm(b[4])
            m = CAP.match(text)
            if not m or m.group(1).lower() in found:
                continue
            cap = pymupdf.Rect(b[:4])
            box = figure_box(cap, els, page)
            if not box:
                continue
            box = trim(box, cap, blockers)
            # a figure is drawing: at least 3 drawing shapes inside, and text labels only right next to them
            inside = [d for d in draws if box.contains(d)]
            if len(inside) < 3:
                continue
            art = pymupdf.Rect(inside[0])
            for d in inside[1:]:
                art |= d
            box = pymupdf.Rect(max(box.x0, art.x0 - 60), max(box.y0, art.y0 - 14), min(box.x1, art.x1 + 60), min(box.y1, art.y1 + 14))
            if box.width < 40 or box.height < 30:
                continue
            pix = page.get_pixmap(matrix=pymupdf.Matrix(ZOOM, ZOOM), clip=box)
            im = Image.open(io.BytesIO(pix.tobytes("png"))).convert("RGB")
            if im.width > MAX_W:
                im = im.resize((MAX_W, round(im.height * MAX_W / im.width)), Image.LANCZOS)
            num = m.group(1).lower()
            out = img_dir / cid / f"{num}.webp"
            out.parent.mkdir(parents=True, exist_ok=True)
            im.save(out, "WEBP", quality=72, method=6)
            caption = norm(re.split(r"(?=\bFig(?:ure|\.)\s*\d+\.\d+)", text)[1] if text.count("Fig") > 1 else text)
            found[num] = {"caption": caption[:200], "w": im.width, "h": im.height}
    return found


def main() -> None:
    a = sys.argv[1:]
    img = Path(a[a.index("--img") + 1])
    out = Path(a[a.index("--out") + 1])
    dirs = [Path(x) for x in a if not x.startswith("--") and Path(x) not in (img, out)]
    result: dict[str, dict] = {}
    for d in dirs:
        for pdf in sorted(d.glob("*.pdf")):
            cid = chapter_id(pdf.name)
            if cid:
                result[cid] = figures(pdf, img, cid)
    out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: len(v) for k, v in result.items()}))


if __name__ == "__main__":
    main()
