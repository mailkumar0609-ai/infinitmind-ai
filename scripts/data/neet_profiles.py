"""NEET-level profile of every chapter, from the real past questions (what "NEET level" means for that chapter).

For each chapter: how many past questions, how many in recent papers (2021-2026), the mix of question styles (recent
papers weigh 3x, as the setter's habits change), the share of numericals, the years it was asked, and up to 5 recent
example question ids. Used by the lesson writer and the question generator to aim at the right level and format, and
by the strict gate's NEET-level comparison (CLAUDE.md rule 4, founder decision 2026-10-29).

usage: python3 scripts/data/neet_profiles.py [out.json]   (default data/processed/neet_profiles.json)
"""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

P = Path(__file__).resolve().parents[2] / "data" / "processed"
QUESTION_FILES = ["biology_2007_2025.jsonl", "biology_2026_questions.jsonl", "physics_2007_2025.jsonl",
                  "chemistry_2007_2025.jsonl", "physics_chemistry_examgoal.jsonl"]
TAG_FILES = ["biology_tags.jsonl", "biology_tags_2026.jsonl", "pc_tags.jsonl"]
RECENT_FROM = 2021
RECENT_WEIGHT = 3


def load(name):
    p = P / name
    return [json.loads(l) for l in p.open(encoding="utf-8") if l.strip()] if p.exists() else []


def build(questions: list[dict], tags: list[dict]) -> dict:
    chapter = {t["id"]: t["chapter_id"] for t in tags if t.get("chapter_id") and not t.get("duplicate_of")}
    by_ch: dict[str, list[dict]] = defaultdict(list)
    for q in questions:
        ch = chapter.get(q["id"])
        if ch and q.get("year"):
            by_ch[ch].append(q)
    out = {}
    for ch, qs in sorted(by_ch.items()):
        styles = Counter()
        for q in qs:
            styles[q.get("style") or "direct"] += RECENT_WEIGHT if int(q["year"]) >= RECENT_FROM else 1
        total_w = sum(styles.values())
        recent = sorted((q for q in qs if int(q["year"]) >= RECENT_FROM), key=lambda q: (-int(q["year"]), q["id"]))
        clean = [q for q in recent if not (q.get("review_reason") or "").strip() or "checked twice" in (q.get("review_reason") or "")]
        out[ch] = {
            "questions": len(qs),
            "recent": len(recent),
            "years": sorted({int(q["year"]) for q in qs}),
            "styles": {k: round(v / total_w, 3) for k, v in styles.most_common()},
            "numerical_share": round(sum(1 for q in qs if q.get("style") == "numerical") / len(qs), 3),
            "examples": [q["id"] for q in (clean or recent)[:5]],
        }
    return out


def main(out_path: str | None = None) -> int:
    questions = [q for f in QUESTION_FILES for q in load(f)]
    tags = [t for f in TAG_FILES for t in load(f)]
    prof = build(questions, tags)
    out = Path(out_path) if out_path else P / "neet_profiles.json"
    out.write_text(json.dumps(prof, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps({"chapters": len(prof), "questions": sum(v["questions"] for v in prof.values())}))
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
