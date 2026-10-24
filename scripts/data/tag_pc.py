"""Tag every Physics and Chemistry past-paper question to chapter, concept and NCERT section.

Inputs (data/processed/): physics_2007_2025.jsonl, chemistry_2007_2025.jsonl, physics_chemistry_examgoal.jsonl,
ncert_sections_pc.jsonl (ncert_sections_pc.py), pc_tag_reviews.json (checked tags, see below).

First pass (deterministic, no LLM): every concept's keyword regex (ncert_pc_concepts.py) is matched against the stem
and options; a chapter scores the sum of its concepts' distinct keyword hits plus W_TFIDF x the TF-IDF similarity of
the question to the chapter's NCERT text. The best chapter of the question's subject wins; inside it the best concept
(ties: TF-IDF against the concept's sections). The section is the concept's NCERT section most similar to the question.

Reviews: pc_tag_reviews.json {question_id: concept_id} — every question's first-pass tag was read and checked by
Claude (AI, not a teacher) against the question in Oct 2026 (about 1 in 3 corrected: p-block, s-block, gases, solid
state and similar topics the keywords miss, and Physics questions that mention a second topic). The file holds the
checked tag of every question, so a later change to the keywords cannot silently move a checked question; new
questions get the first-pass tag until they are checked.

Outputs (data/processed/):
  pc_tags.jsonl              {id, year, subject, chapter_id, concepts: [[concept_id, 1.0]], source}
                             (same shape as biology_tags*.jsonl; source "auto" or "review")
  question_sections_pc.jsonl {id, year, chapter_id, concept_id, section_id, score}
  curriculum_pc.json         {chapters: [...], concepts: [...]} for the database (scripts/db/load_ncert.mjs)

usage: python3 scripts/data/tag_pc.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ncert_pc_concepts import CHAPTERS, concept_id, concept_in_syllabus  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "data" / "processed"
Q_FILES = ["physics_2007_2025.jsonl", "chemistry_2007_2025.jsonl", "physics_chemistry_examgoal.jsonl"]
W_TFIDF = 3.0
BOILER = re.compile(r"choose the correct answer from the options given below|given below are two statements|"
                    r"in the light of the above statements|match list-?i+ with list-?i+|statement[- ]i+|assertion|reason",
                    re.I)


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.open(encoding="utf-8") if x.strip()] if path.exists() else []


def questions() -> list[dict]:
    rows = []
    for name in Q_FILES:
        rows += load_jsonl(P / name)
    return rows


def text_of(q: dict) -> str:
    return BOILER.sub(" ", (q.get("stem_en") or "") + " " + " ".join((q.get("options_en") or {}).values()))


class Tagger:
    def __init__(self, sections: list[dict]):
        self.sections = sections
        self.concepts = []  # (concept_id, chapter_id, subject, compiled regex, [section numbers])
        self.chapter_subject = {}
        for ch, subj, _cls, _no, _name, _cur, cs in CHAPTERS:
            self.chapter_subject[ch] = subj
            for slug, _n, rx, secs in cs:
                self.concepts.append((concept_id(ch, slug), ch, subj, re.compile(rx, re.I), secs))
        by_ch = defaultdict(list)
        for s in sections:
            by_ch[s["chapter_id"]].append(s["title"] + " " + s["text"])
        self.ch_ids = sorted(by_ch)
        self.vec = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2), min_df=1, max_df=0.5)
        self.vec.fit([s["title"] + " " + s["text"] for s in sections])
        self.Xch = self.vec.transform([" ".join(by_ch[c]) for c in self.ch_ids])
        self.Xsec = self.vec.transform([s["title"] + " " + s["text"] for s in sections])

    def section_for(self, cid: str, chapter: str, qv) -> tuple[str | None, float]:
        secs = next(c[4] for c in self.concepts if c[0] == cid)
        idx = [i for i, s in enumerate(self.sections) if s["chapter_id"] == chapter and s["words"] >= 30
               and any(s["number"] == n or s["number"].startswith(n + ".") for n in secs)]
        if not idx:
            return None, 0.0
        sc = (self.Xsec[idx] @ qv.T).toarray().ravel()
        best = int(np.argmax(sc))
        return self.sections[idx[best]]["id"], float(sc[best])

    def tag(self, q: dict) -> dict:
        text = text_of(q)
        qv = self.vec.transform([text])
        sim = dict(zip(self.ch_ids, (self.Xch @ qv.T).toarray().ravel()))
        hits = {}
        for cid, ch, subj, rx, _ in self.concepts:
            if subj == q["subject"]:
                hits[cid] = len({m.group(0).lower() for m in rx.finditer(text)})
        ch_score = Counter()
        for cid, ch, subj, _, _ in self.concepts:
            if subj == q["subject"]:
                ch_score[ch] += hits[cid]
        for ch in {c[1] for c in self.concepts if c[2] == q["subject"]}:
            ch_score[ch] += W_TFIDF * sim.get(ch, 0.0)
        chapter, top = max(ch_score.items(), key=lambda kv: (kv[1], kv[0]))
        cands = [c for c in self.concepts if c[1] == chapter]
        best = max(cands, key=lambda c: (hits[c[0]], self.section_for(c[0], chapter, qv)[1]))
        section, s_score = self.section_for(best[0], chapter, qv)
        second = sorted(ch_score.values(), reverse=True)[1] if len(ch_score) > 1 else 0.0
        return {"chapter_id": chapter, "concept_id": best[0], "section_id": section, "score": round(s_score, 3),
                "margin": round(top - second, 3), "keyword_hits": hits[best[0]]}


def chapter_of_concept(cid: str) -> str:
    return re.match(r"^((?:phy|che)1[12]-(?:ch|x)\d\d)", cid).group(1)


def curriculum() -> dict:
    chapters, concepts = [], []
    for ch, subj, cls, no, name, cur, cs in CHAPTERS:
        chapters.append({"id": ch, "subject_id": subj, "ncert_class": cls, "ncert_chapter_no": no, "name_en": name,
                         "in_current_syllabus": cur})
        for slug, cname, _rx, _secs in cs:
            cid = concept_id(ch, slug)
            concepts.append({"id": cid, "chapter_id": ch, "name_en": cname, "in_current_syllabus": concept_in_syllabus(cid, cur)})
    return {"chapters": chapters, "concepts": concepts}


def main() -> int:
    (P / "curriculum_pc.json").write_text(json.dumps(curriculum(), ensure_ascii=False, indent=1), encoding="utf-8")
    sections = load_jsonl(P / "ncert_sections_pc.jsonl")
    tagger = Tagger(sections)
    known = {c[0] for c in tagger.concepts}
    rp = P / "pc_tag_reviews.json"
    reviews = json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else {}
    bad = [k for k, v in reviews.items() if v not in known]
    if bad:
        raise SystemExit(f"unknown concept in pc_tag_reviews.json: {bad[:5]}")
    tags, qsec = [], []
    for q in questions():
        t = tagger.tag(q)
        src = "auto"
        if q["id"] in reviews:
            cid = reviews[q["id"]]
            ch = chapter_of_concept(cid)
            sec, sc = tagger.section_for(cid, ch, tagger.vec.transform([text_of(q)]))
            t.update(chapter_id=ch, concept_id=cid, section_id=sec, score=round(sc, 3))
            src = "review"
        tags.append({"id": q["id"], "year": q["year"], "subject": q["subject"], "chapter_id": t["chapter_id"],
                     "concepts": [[t["concept_id"], 1.0]], "source": src, "margin": t["margin"]})
        qsec.append({"id": q["id"], "year": q["year"], "chapter_id": t["chapter_id"], "concept_id": t["concept_id"],
                     "section_id": t["section_id"], "score": t["score"]})
    for name, rows in (("pc_tags.jsonl", tags), ("question_sections_pc.jsonl", qsec)):
        with (P / name).open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(json.dumps({"questions": len(tags), "reviewed": sum(t["source"] == "review" for t in tags),
                      "by_chapter": len({t["chapter_id"] for t in tags}),
                      "no_section": sum(r["section_id"] is None for r in qsec)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
