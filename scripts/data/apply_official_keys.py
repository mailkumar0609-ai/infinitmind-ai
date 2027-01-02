"""Put NTA's own final keys into the NEET question files, so that loading them again cannot bring back an older answer.

Input  data/processed/official_keys.json   {question id: {a: answer, s: official | disputed, n: note, src: where the key comes from}}
       read from NTA's key PDFs on 2 January 2027: 2021 (M1), 2022 (Q2), 2024 (Q1), 2025 (45), the 2026 re-exam (final keys) and the
       cancelled 2026 exam (NTA's provisional key; no final one was made).
Output answer and answer_source in the question files, in place (safe to re-run; run after apply_pc_checks.py).

usage: python3 scripts/data/apply_official_keys.py
"""
import json
import sys
from pathlib import Path

P = Path(__file__).resolve().parents[2] / "data" / "processed"
FILES = ["physics_2007_2025.jsonl", "chemistry_2007_2025.jsonl", "physics_chemistry_examgoal.jsonl",
         "biology_2007_2025.jsonl", "biology_2026_main.jsonl", "biology_2026_questions.jsonl"]


def apply(rows: list[dict], keys: dict[str, dict]) -> int:
    changed = 0
    for r in rows:
        k = keys.get(r["id"])
        if not k or k["s"] != "official":
            continue
        changed += r.get("answer") != k["a"]
        r["answer"], r["answer_source"] = k["a"], k["src"]
    return changed


def main() -> int:
    keys = json.loads((P / "official_keys.json").read_text(encoding="utf-8"))
    for name in FILES:
        path = P / name
        rows = [json.loads(l) for l in path.open(encoding="utf-8") if l.strip()]
        n = apply(rows, keys)
        path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        print(name, "answers changed:", n)
    return 0


if __name__ == "__main__":
    sys.exit(main())
