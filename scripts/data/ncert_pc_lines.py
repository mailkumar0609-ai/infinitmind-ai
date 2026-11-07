"""NCERT Physics + Chemistry: passages, lines, question -> line links, tiers and draft line cards.

The Physics/Chemistry counterpart of ncert_chunks.py + line_links.py + ncert_lines.py (Biology), using the same
functions so both work the same way:
  passages  whole sentences, about 140 words, never across sections (ncert_chunks.build_chunks)
  lines     every sentence of 6+ words (ncert_lines.build_lines), ids like phy12-ch03-s3.4-p2-l3
  links     every line of the question's subject competes (word + character + passage TF-IDF, line_links.Matcher),
            then the question's checked tag (pc_tags.jsonl) weighs in: lines in the sections of its concept count
            100%, other lines of its chapter IN_CHAPTER, lines of other chapters OTHER_CHAPTER; worked examples,
            exercises and questions inside the text ("Example 5.3", "…?") count NOT_TEXT (a numerical question
            otherwise lands on the example that shares its numbers, not on the idea it tests). Question text =
            stem + correct option twice. Questions tagged to a chapter with no NCERT text (removed chapters, p-Block,
            practical chemistry) get no link; p-Block 13-14 and 15-18 read NCERT Exemplar text instead
            (ncert_sections_extra_pc.jsonl from exemplar_sections_pc.py).
  tiers     gold / high / core / rest from the links (ncert_lines.assign_tiers)
  cards     fill-the-blank drafts for gold/high lines (ncert_lines.build_cards); lines that are mostly formula
            (the text layer breaks equations) get none. The card check in line_card_reviews.json decides (ok / fix /
            reject); checked cards go live through load_ncert.mjs, unchecked ones stay drafts (CLAUDE.md rule 4).

Inputs (data/processed/): ncert_sections_pc.jsonl, ncert_sections_extra_pc.jsonl (optional), pc_tags.jsonl, physics_2007_2025.jsonl, chemistry_2007_2025.jsonl,
physics_chemistry_examgoal.jsonl, line_link_reviews_pc.json (optional {question_id: {"line_id": id | null, "by": ...}})
Outputs (data/processed/): ncert_chunks_pc.jsonl, ncert_lines_pc.jsonl, question_lines_pc.jsonl, line_cards_pc.jsonl

usage: python3 scripts/data/ncert_pc_lines.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from line_links import MIN_SCORE, Matcher, question_text  # noqa: E402
from ncert_chunks import MIN_SECTION_WORDS, build_chunks  # noqa: E402
from ncert_lines import assign_tiers, build_cards, build_lines  # noqa: E402
from ai_links import ai_links  # noqa: E402
from ncert_pc_concepts import CHAPTERS, concept_id  # noqa: E402
from tag_pc import Q_FILES  # noqa: E402

IN_CHAPTER, OTHER_CHAPTER, NOT_TEXT = 0.8, 0.55, 0.75
CONCEPT_SECTIONS = {concept_id(ch[0], c[0]): c[3] for ch in CHAPTERS for c in ch[6]}
NOT_TEXT_RE = re.compile(r"\b(Example|EXAMPLE|Answer|Solution|Problem)\b|\?\s*$")

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()] if path.exists() else []


def mostly_words(text: str) -> bool:
    """False for lines the PDF text layer turned into formula debris ("F = – k x ( 5.3 )", "v 2 – v 0 2 = 2 a x")."""
    tokens = text.split()
    words = [t for t in tokens if re.fullmatch(r"[A-Za-z][a-z]{2,}[,.;:]?", t)]
    return len(tokens) >= 6 and len(words) >= 0.6 * len(tokens)


def subject_of(chapter_id: str) -> str:
    return "physics" if chapter_id.startswith("phy") else "chemistry"


def build():
    extra = P / "ncert_sections_extra_pc.jsonl"  # NCERT Exemplar text for syllabus chapters missing from the books
    sections = [s for s in load_jsonl(P / "ncert_sections_pc.jsonl") + (load_jsonl(extra) if extra.exists() else [])
                if s["words"] >= MIN_SECTION_WORDS]
    chunks = build_chunks(sections)
    lines = build_lines(chunks)
    questions = {q["id"]: q for name in Q_FILES for q in load_jsonl(P / name)}
    tags = {t["id"]: t for t in load_jsonl(P / "pc_tags.jsonl")}
    chapter_of = {k: t["chapter_id"] for k, t in tags.items()}
    by_id = {l["id"]: l for l in lines}

    def weight(line_id: str, qid: str) -> float:
        l, ch = by_id[line_id], chapter_of[qid]
        secs = CONCEPT_SECTIONS.get(tags[qid]["concepts"][0][0], [])
        num = l["section_id"].split("-s", 1)[1]
        w = 1.0 if l["chapter_id"] == ch and any(num == n or num.startswith(n + ".") for n in secs) else \
            IN_CHAPTER if l["chapter_id"] == ch else OTHER_CHAPTER
        return w * (NOT_TEXT if NOT_TEXT_RE.search(l["text"]) else 1.0)

    rp = P / "line_link_reviews_pc.json"
    reviews = json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else {}
    content = {c["id"]: c["content"] for c in chunks}
    links = []
    for subj in ("physics", "chemistry"):
        pool = [l for l in lines if subject_of(l["chapter_id"]) == subj]
        m = Matcher(pool, content)
        for qid in sorted(q for q in questions if questions[q]["subject"] == subj):
            ch = chapter_of.get(qid)
            if not ch:
                continue
            r = reviews.get(qid)
            if r is not None:
                if r.get("line_id"):
                    links.append({"question_id": qid, "line_id": r["line_id"], "score": None, "margin": None, "source": r.get("by", "review")})
                continue
            top = m.candidates(question_text(questions[qid], questions[qid].get("answer")), ch, k=60)
            top = sorted(((i, sc * weight(i, qid) / (1.0 if by_id[i]["chapter_id"] == ch else 0.8)) for i, sc in top),
                         key=lambda t: -t[1])  # Matcher already scaled other chapters by 0.8; replace that by weight()
            if top and top[0][1] >= MIN_SCORE:
                margin = top[0][1] - (top[1][1] if len(top) > 1 else 0.0)
                links.append({"question_id": qid, "line_id": top[0][0], "score": round(top[0][1], 4), "margin": round(margin, 4), "source": "auto"})
    known = {l["id"]: l for l in lines}
    tier_links = links + ai_links(known, already={k["question_id"] for k in links})
    assign_tiers(lines, tier_links, [{"chunk_id": known[k["line_id"]]["chunk_id"]} for k in tier_links],
                 {k: int(v.get("year") or 0) for k, v in questions.items()})
    cp = P / "line_card_reviews.json"  # the card check (shared with Biology; line ids are unique across subjects)
    card_reviews = json.loads(cp.read_text(encoding="utf-8")) if cp.exists() else None
    cards = [c for c in build_cards(lines, questions, card_reviews) if mostly_words(known[c["line_id"]]["text"])]
    return chunks, lines, links, cards


def main() -> int:
    chunks, lines, links, cards = build()
    for name, rows in (("ncert_chunks_pc.jsonl", chunks), ("ncert_lines_pc.jsonl", lines),
                       ("question_lines_pc.jsonl", links), ("line_cards_pc.jsonl", cards)):
        with (P / name).open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"passages": len(chunks), "lines": len(lines), "links": len(links),
                      "linked_by_subject": Counter(subject_of(k["line_id"]) for k in links),
                      "tiers": Counter(l["tier"] for l in lines), "cards": len(cards)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
