"""NCERT Biology figures as readable lines: caption + the labels drawn on the diagram.

Why: NEET asks more and more about NCERT diagrams (the pBR322 map, flower sections, the bioreactor, ECG, muscle
types: about 5-7% of the Biology paper since 2024), but the figures are drawn as pictures, so their labels are not in
the text layer and the reading order could not rank them.

For each caption "Figure x.y ..." (text layer), the figure region is the area between the caption and the body text
above it (or below it for captions at the top of a figure) in the same page; that region is rendered at 300 dpi and
read with tesseract OCR. Label words are kept when they are English or look like biological names (Capitalised words,
known NCERT words); the caption lines themselves are taken from the text layer.

Output data/processed/ncert_figures_bio.jsonl
  {id: "bio12-ch09-fig9.4", chapter_id, figure: "9.4", caption, labels: [..], text: "Figure 9.4 caption. Labels: ..."}
ncert_lines.add_figure_lines() turns each row into a line of the paragraph that first mentions the figure.

usage: python3 scripts/data/ncert_figures_bio.py <dir with kebo1NN.pdf / lebo1NN.pdf>
"""
from __future__ import annotations

import glob
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import pymupdf

P = Path(__file__).resolve().parents[2] / "data" / "processed"
CAPTION = re.compile(r"^\s*Figure\s+(\d{1,2}\.\d{1,2})\b\s*(.*)")
BODY_SIZE = 10.2


def vocab() -> set[str]:
    words = set()
    for l in map(json.loads, open(P / "ncert_lines.jsonl", encoding="utf-8")):
        words.update(w.lower() for w in re.findall(r"[A-Za-z]{3,}", l["text"]))
    return words


def page_lines(page):
    out = []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            sp = [s for s in l["spans"] if s["text"].strip()]
            if sp:
                out.append({"bbox": l["bbox"], "size": sp[0]["size"], "text": " ".join(s["text"].strip() for s in sp)})
    return out


def ocr(page, clip) -> str:
    pix = page.get_pixmap(dpi=300, clip=clip)
    with tempfile.NamedTemporaryFile(suffix=".png") as f:
        pix.save(f.name)
        r = subprocess.run(["tesseract", f.name, "-", "--psm", "11"], capture_output=True, text=True)
    return r.stdout


def keep_labels(raw: str, known: set[str]) -> list[str]:
    from wordfreq import zipf_frequency  # very common lone words ("for", "the") are not labels
    out = []
    for line in raw.splitlines():
        words = [w for w in re.findall(r"[A-Za-z][A-Za-z\-']{2,}", line)]
        good = [w for w in words if w.lower() in known and (zipf_frequency(w.lower(), "en") < 5.5 or len(words) > 1)]
        if good and len(good) >= 0.6 * len(words) and len(good) <= 6:  # labels are short; sentences are body text
            lab = " ".join(good)
            if lab.lower() not in {o.lower() for o in out}:
                out.append(lab)
    return out


def figures(pdf: str, chapter_id: str, known: set[str]) -> list[dict]:
    doc = pymupdf.open(pdf)
    rows, seen = [], set()
    for page in doc:
        lines = page_lines(page)
        H = page.rect.height
        for i, l in enumerate(lines):
            m = CAPTION.match(l["text"])
            if not m or l["size"] > BODY_SIZE or m.group(1) in seen:
                continue
            fig = m.group(1)
            seen.add(fig)
            # caption = this line, text on the same row to its right, and the small-font lines just below it
            y0 = l["bbox"][1]
            row = [n for n in lines if n is not l and n["size"] <= BODY_SIZE and abs(n["bbox"][1] - y0) < 3 and n["bbox"][0] > l["bbox"][0]]
            cap_lines = [l] + row
            cap = [m.group(2)] + [n["text"] for n in row]
            x0 = min(n["bbox"][0] for n in cap_lines)
            x1 = max(n["bbox"][2] for n in cap_lines)
            y_end = max(n["bbox"][3] for n in cap_lines)
            for n in lines[i + 1:i + 14]:
                if n in cap_lines:
                    continue
                if n["size"] <= BODY_SIZE and 0 <= n["bbox"][1] - y_end < 6 and n["bbox"][0] < x1 and n["bbox"][2] > x0:
                    cap.append(n["text"])
                    y_end = n["bbox"][3]
            caption = re.sub(r"\s+", " ", " ".join(cap)).strip()
            col = lambda n: n["bbox"][0] < x1 + 40 and n["bbox"][2] > x0 - 40  # noqa: E731  overlaps the caption's column
            body = [n for n in lines if n["size"] > BODY_SIZE and (n["bbox"][2] - n["bbox"][0]) > 120]
            others = [n for n in lines if n is not l and CAPTION.match(n["text"])]
            above = [n["bbox"][3] for n in body + others if col(n) and n["bbox"][3] <= y0 - 2]
            top = max(above) if above else 70
            if y0 - top >= 40:
                clip = pymupdf.Rect(30, top, page.rect.width - 30, y0)
            else:  # caption at the top of its figure: look below it
                below = [n["bbox"][1] for n in body + others if col(n) and n["bbox"][1] >= y_end + 2]
                clip = pymupdf.Rect(30, y_end, page.rect.width - 30, min(below) if below else H - 60)
            for n in body:  # keep body text beside the figure out of the picture
                if n["bbox"][1] < clip.y1 and n["bbox"][3] > clip.y0:
                    if n["bbox"][2] <= x0 + 5:
                        clip.x0 = max(clip.x0, n["bbox"][2] + 2)
                    elif n["bbox"][0] >= x1 - 5:
                        clip.x1 = min(clip.x1, n["bbox"][0] - 2)
            labels = keep_labels(ocr(page, clip), known) if clip.height > 30 and clip.width > 30 else []
            cap_words = set(caption.lower().split())
            labels = [x for x in labels if not set(x.lower().split()) <= cap_words][:40]
            text = f"Figure {fig} {caption}." + (" Labels (read from the figure): " + "; ".join(labels) + "." if labels else "")
            rows.append({"id": f"{chapter_id}-fig{fig}", "chapter_id": chapter_id, "figure": fig, "caption": caption,
                         "labels": labels, "text": text})
    return rows


def main(src: str) -> int:
    known = vocab()
    rows = []
    for pdf in sorted(glob.glob(os.path.join(src, "**", "*.pdf"), recursive=True)):
        m = re.search(r"([kl])ebo1(\d\d)\.pdf$", pdf)
        if m:
            rows += figures(pdf, f"bio{'11' if m.group(1) == 'k' else '12'}-ch{m.group(2)}", known)
    with (P / "ncert_figures_bio.jsonl").open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"figures": len(rows), "with_labels": sum(1 for r in rows if r["labels"]),
                      "labels": sum(len(r["labels"]) for r in rows)}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
