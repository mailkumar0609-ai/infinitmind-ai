"""Page furniture of the NCERT PDFs: figure captions and figure/margin labels, i.e. text printed SMALLER than the
body text (or any block starting "Figure N.N"). The text extraction joined these into sentences; the reader removes
exactly these strings (src/lib/ncertClean.ts removeFurniture). Display only: stored lines are never changed.

usage: python3 scripts/ncert/furniture.py PDF_DIR... --out data/processed/ncert_furniture.json
PDF names follow NCERT: kebo1NN = Biology XI ch NN, lebo1NN = Biology XII, keph/leph Physics, kech/lech Chemistry.
"""
from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

import pymupdf

PREFIX = {"kebo1": "bio11", "lebo1": "bio12", "keph1": "phy11", "leph1": "phy12", "kech1": "che11", "lech1": "che12", "keph2": "phy11", "kech2": "che11", "leph2": "phy12", "lech2": "che12"}
PART2 = {"keph2": 7, "kech2": 6, "leph2": 8, "lech2": 5}  # part-2 books continue the chapter numbering (checked against each first page)


def chapter_id(name: str) -> str | None:
    m = re.match(r"^([kl]e(?:bo|ph|ch)\d)(\d\d)\.pdf$", name)
    if not m or m.group(1) not in PREFIX:
        return None
    n = int(m.group(2)) + PART2.get(m.group(1), 0)
    return f"{PREFIX[m.group(1)]}-ch{n:02d}"


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def furniture(pdf: Path) -> list[str]:
    doc = pymupdf.open(pdf)
    sizes: collections.Counter = collections.Counter()
    for page in doc:
        for b in page.get_text("dict")["blocks"]:
            for line in b.get("lines", []):
                for s in line["spans"]:
                    sizes[round(s["size"], 1)] += len(s["text"])
    body = sizes.most_common(1)[0][0]
    out: list[str] = []
    for page in doc:
        for b in page.get_text("dict")["blocks"]:
            lines = [(norm(" ".join(s["text"] for s in l["spans"])), max((s["size"] for s in l["spans"]), default=0)) for l in b.get("lines", [])]
            lines = [(t, sz) for t, sz in lines if t]
            if not lines:
                continue
            text = norm(" ".join(t for t, _ in lines))
            small = all(sz < body - 0.4 for _, sz in lines)
            if (small or re.match(r"^Fig(ure|\.)\s*\d+\.\d+", text)) and re.search(r"[A-Za-z]{2}", text):
                if re.fullmatch(r"Reprint 20\d\d-\d\d|\d{1,3}|BIOLOGY|PHYSICS|CHEMISTRY", text):
                    continue
                # a caption block often holds several captions: split before each "Figure N.N"
                for part in re.split(r"(?=\bFig(?:ure|\.)\s*\d+\.\d+)", text):
                    part = norm(part)
                    if len(part) >= 3 and len(part) <= 200:
                        out.append(part)
    return sorted(set(out), key=lambda s: -len(s))


def main() -> None:
    args = sys.argv[1:]
    out_path = Path(args[args.index("--out") + 1]) if "--out" in args else None
    dirs = [Path(a) for a in args if not a.startswith("--") and (out_path is None or Path(a) != out_path)]
    result: dict[str, list[str]] = {}
    for d in dirs:
        for pdf in sorted(d.glob("*.pdf")):
            cid = chapter_id(pdf.name)
            if cid:
                result[cid] = furniture(pdf)
    text = json.dumps(result, ensure_ascii=False, indent=0)
    if out_path:
        out_path.write_text(text, encoding="utf-8")
    print(json.dumps({k: len(v) for k, v in result.items()}))


if __name__ == "__main__":
    main()
