"""OpenStax depth passages: text of the OpenStax books, split into passages and mapped to NCERT chapters.

Founder decision 2026-10-29 (CLAUDE.md rule 6): depth beyond NCERT may come from OpenStax, credited on every use.
The books are CC BY-NC-SA 4.0 (Rice University); every passage carries its credit line and source link.

Books: College Physics 2e, Chemistry 2e, Biology 2e (CNXML sources from github.com/openstax, cached in
data/raw/openstax/). End-of-chapter exercises, summaries, glossaries and key-term lists are left out (they are
the book's own question bank, not explanation). Each module (book section) is mapped to the closest NCERT chapter
of the same subject by TF-IDF similarity with the NCERT text (data/processed/ncert_chunks.jsonl, ncert_chunks_pc.jsonl); modules with no
clear match are left out.

Output: data/processed/openstax_passages.jsonl
  {id, subject, book, chapter_title, module_id, section, chapter_id, sim, text, url, credit}

usage: python3 scripts/data/openstax.py [--offline]   (--offline: use only the cache)
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "openstax"
OUT = ROOT / "data" / "processed" / "openstax_passages.jsonl"
GH = "https://raw.githubusercontent.com/openstax"
BOOKS = [  # (subject group, repo, slug, title, NCERT id prefix)
    ("physics", "osbooks-college-physics-bundle", "college-physics-2e", "College Physics 2e", "phy"),
    ("chemistry", "osbooks-chemistry-bundle", "chemistry-2e", "Chemistry 2e", "che"),
    ("biology", "osbooks-biology-bundle", "biology-2e", "Biology 2e", "bio"),
]
LICENSE = "CC BY-NC-SA 4.0"
CREDIT = "OpenStax, {book} (Rice University), {license}. Download for free at https://openstax.org"
SKIP_CLASS = re.compile(r"exercise|problem|question|summary|glossary|key-term|key-equation|review|critical|test-prep|references|section-quiz", re.I)
SURE_SIM, MIN_SIM, MIN_RATIO = 0.10, 0.06, 1.2
PASSAGE_CHARS = 1500

NS = {"c": "http://cnx.rice.edu/cnxml", "md": "http://cnx.rice.edu/mdml", "col": "http://cnx.rice.edu/collxml"}
M = "{http://www.w3.org/1998/Math/MathML}"
C = "{http://cnx.rice.edu/cnxml}"


def fetch(url: str, cache: Path, offline: bool) -> str | None:
    if cache.exists():
        return cache.read_text(encoding="utf-8")
    if offline:
        return None
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            text = r.read().decode("utf-8")
    except Exception as e:  # noqa: BLE001
        print(f"skip {url}: {e}", file=sys.stderr)
        return None
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(text, encoding="utf-8")
    return text


def chapters(collection_xml: str) -> list[tuple[str, list[str]]]:
    """[(chapter title, [module ids])] in book order; front/back matter (modules outside a chapter) left out."""
    root = ET.fromstring(collection_xml)
    out = []
    for sub in root.iter(f"{{{NS['col']}}}subcollection"):
        title = sub.findtext("md:title", default="", namespaces=NS).strip()
        mods = [m.get("document") for m in sub.iter(f"{{{NS['col']}}}module")]
        nested = sum(1 for _ in sub.iter(f"{{{NS['col']}}}subcollection")) > 1  # a unit holding chapters (Biology)
        if mods and not nested:
            out.append((title, mods))
    return out


def math_text(el: ET.Element) -> str:
    tag = el.tag.replace(M, "")
    kids = [math_text(k) for k in el]
    if tag == "mfrac" and len(kids) == 2:
        return f"({kids[0]})/({kids[1]})"
    if tag in ("msup", "msubsup") and len(kids) >= 2:
        return f"{kids[0]}_{kids[1]}^{kids[2]}" if tag == "msubsup" and len(kids) == 3 else f"{kids[0]}^{kids[1]}"
    if tag == "msub" and len(kids) == 2:
        return f"{kids[0]}_{kids[1]}"
    if tag in ("msqrt",):
        return f"sqrt({''.join(kids)})"
    return (el.text or "").strip() + "".join(kids)


def text_of(el: ET.Element) -> str:
    parts = [el.text or ""]
    for k in el:
        if k.tag.startswith(M):
            parts.append(" " + math_text(k) + " ")
        elif k.tag in (f"{C}figure", f"{C}media", f"{C}note") and k.get("class") in (None, "", "media-2"):
            pass
        else:
            parts.append(text_of(k))
        parts.append(k.tail or "")
    return re.sub(r"\s+", " ", "".join(parts)).strip()


def module_blocks(cnxml: str) -> tuple[str, list[tuple[str, str]]]:
    """(module title, [(section heading, paragraph text)]) without exercise/summary sections and figures."""
    root = ET.fromstring(cnxml)
    title = (root.findtext(f"{C}title") or "").strip()
    blocks: list[tuple[str, str]] = []

    def walk(el: ET.Element, heading: str) -> None:
        for k in el:
            cls = k.get("class") or ""
            if SKIP_CLASS.search(cls) or k.tag == f"{C}figure" or k.tag == f"{C}table":
                continue
            if k.tag == f"{C}section":
                walk(k, (k.findtext(f"{C}title") or heading).strip())
            elif k.tag in (f"{C}para", f"{C}list", f"{C}equation"):
                t = text_of(k)
                if len(t) > 30:
                    blocks.append((heading, t))
            elif k.tag in (f"{C}example", f"{C}note"):
                t = text_of(k)
                if len(t) > 30 and not SKIP_CLASS.search(cls):
                    blocks.append((heading, ("Example: " if k.tag == f"{C}example" else "") + t))

    content = root.find(f"{C}content")
    if content is not None:
        walk(content, title)
    return title, blocks


def passages(blocks: list[tuple[str, str]], limit: int = PASSAGE_CHARS) -> list[tuple[str, str]]:
    """Joins paragraphs of the same section into passages of at most `limit` characters (a longer paragraph stays whole)."""
    out: list[tuple[str, str]] = []
    for head, t in blocks:
        if out and out[-1][0] == head and len(out[-1][1]) + 1 + len(t) <= limit:
            out[-1] = (head, out[-1][1] + "\n" + t)
        else:
            out.append((head, t))
    return out


def map_chapters(texts: list[str], chunks: list[tuple[str, str]]) -> list[tuple[str | None, float]]:
    """Best NCERT chapter for each text, or None when unclear. A chapter's score is the mean TF-IDF cosine of its 3
    closest NCERT passages; accepted when the score is high, or fairly high and clearly ahead of the next chapter."""
    import numpy as np
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    if not texts or not chunks:
        return [(None, 0.0) for _ in texts]
    vec = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2), max_df=0.5)
    vec.fit([c for _, c in chunks] + texts)
    sims = cosine_similarity(vec.transform(texts), vec.transform([c for _, c in chunks]))
    ids = sorted({k for k, _ in chunks})
    cols = {k: [i for i, (c, _) in enumerate(chunks) if c == k] for k in ids}
    score = np.stack([np.sort(sims[:, cols[k]], axis=1)[:, -3:].mean(axis=1) for k in ids], axis=1)
    out = []
    for row in score:
        order = row.argsort()[::-1]
        best = float(row[order[0]])
        second = float(row[order[1]]) if len(order) > 1 else 0.0
        ok = best >= SURE_SIM or (best >= MIN_SIM and best >= MIN_RATIO * max(second, 1e-9))
        out.append((ids[order[0]] if ok else None, round(best, 3)))
    return out


def main(offline: bool = False) -> int:
    ncert_all: list[tuple[str, str]] = []
    for name in ("ncert_chunks.jsonl", "ncert_chunks_pc.jsonl"):
        for line in (ROOT / "data" / "processed" / name).open(encoding="utf-8"):
            r = json.loads(line)
            ncert_all.append((r["chapter_id"], r["content"]))
    rows = []
    for subject, repo, slug, book, prefix in BOOKS:
        col = fetch(f"{GH}/{repo}/main/collections/{slug}.collection.xml", RAW / slug / "collection.xml", offline)
        if not col:
            continue
        chs = chapters(col)
        mods = [(ct, m) for ct, ms in chs for m in ms]
        with ThreadPoolExecutor(12) as ex:
            xmls = list(ex.map(lambda cm: fetch(f"{GH}/{repo}/main/modules/{cm[1]}/index.cnxml", RAW / slug / f"{cm[1]}.cnxml", offline), mods))
        mod_rows = []
        for (ct, mid), x in zip(mods, xmls):
            if not x:
                continue
            title, blocks = module_blocks(x)
            if blocks:
                mod_rows.append((ct, mid, title, blocks))
        ncert = [(k, c) for k, c in ncert_all if k.startswith(prefix)]
        maps = map_chapters([f"{t} " * 3 + " ".join(b for _, b in bl) for _, _, t, bl in mod_rows], ncert)
        credit = CREDIT.format(book=book, license=LICENSE)
        for (ct, mid, title, blocks), (chapter_id, sim) in zip(mod_rows, maps):
            for i, (head, text) in enumerate(passages(blocks), 1):
                rows.append({
                    "id": f"os-{slug}-{mid}-p{i}", "subject": subject, "book": book, "chapter_title": ct, "module_id": mid,
                    "section": head if head == title else f"{title}: {head}", "chapter_id": chapter_id, "sim": sim,
                    "text": text, "url": f"https://openstax.org/details/books/{slug}", "credit": credit,
                })
    kept = [r for r in rows if r["chapter_id"]]  # unmapped passages are never used
    OUT.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in kept), encoding="utf-8")
    print(json.dumps({"passages": len(rows), "kept": len(kept), "chapters": len({r["chapter_id"] for r in kept})}))
    return 0


if __name__ == "__main__":
    sys.exit(main("--offline" in sys.argv))
