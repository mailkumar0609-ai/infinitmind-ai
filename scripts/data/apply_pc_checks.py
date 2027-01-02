"""Apply the two-pass image check of Physics/Chemistry past-paper questions to the question files.

Input  data/processed/pc_text_checks.jsonl   one line per checked question:
         {id, stem_en, options_en, subject, figure (public/diagrams/<id>.png or null), pass1, pass2, checked}
       pass1 = "ok" | "fixed" (first check rewrote the text from the page image), pass2 = "agree" (a second,
       separate check compared that text with the page image again and found it exact). Only rows with both are here.
Output the question files, updated in place (safe to re-run; re-run after re-extracting the papers):
       physics_2007_2025.jsonl, chemistry_2007_2025.jsonl, physics_chemistry_examgoal.jsonl, biology_2026_main.jsonl
       - stem and options replaced by the checked text
       - flags about damaged / typed / unchecked text and missing figures removed (the figure is now stored)
       - flags about the answer (none, several, bonus) and anything else unknown are kept, so those stay draft
       - note added: "text checked twice against the page image by Claude (AI)" (the loader treats it as clean)
CLAUDE.md rule 1 (founder decision 2026-10-25): such questions may go live when they have an answer.

usage: python3 scripts/data/apply_pc_checks.py
"""
import json
import re
import sys
from pathlib import Path

P = Path(__file__).resolve().parents[2] / "data" / "processed"
FILES = ["physics_2007_2025.jsonl", "chemistry_2007_2025.jsonl", "physics_chemistry_examgoal.jsonl", "biology_2026_main.jsonl"]
CHECKS = P / "pc_text_checks.jsonl"
NOTE = "text checked twice against the page image by Claude (AI)"
# flags that the checked text answers (damage found by the extractors, typed-but-unchecked text, missing figure)
TEXT_FLAGS = re.compile(
    r"^(formulas typed from the page image|needs its figure|needs a figure|symbol or OCR noise|read by OCR|"
    r"expression cut off|formula split|scrambled sub|chemical formula lost|two options are the same|"
    r"option text broken|empty stem or option|not solvable as stored|looks like a Biology question|"
    r"minus sign read as|number broken|starts mid-sentence|answer marker not found|looks like a Biology|"
    r"check against the paper|text checked twice)", re.I)  # 'formulas typed ...; check against the paper' is one flag


def apply(rows: list[dict], checks: dict[str, dict]) -> int:
    n = 0
    for r in rows:
        c = checks.get(r["id"])
        if not c or c.get("pass2") != "agree" or c.get("subject") not in ("physics", "chemistry", "botany", "zoology"):
            continue
        r["stem_en"], r["options_en"] = c["stem_en"], dict(c["options_en"])
        # the subject stays as the paper's section says (the checks only confirm it is not Biology)
        if c.get("figure"):
            r["has_diagram"], r["diagram_path"] = True, c["figure"].removeprefix("public/")
        else:
            r["has_diagram"], r["diagram_path"] = False, None
        keep = [f.strip() for f in (r.get("review_reason") or "").split(";") if f.strip() and not TEXT_FLAGS.match(f.strip())]
        r["review_reason"] = "; ".join([NOTE] + keep)
        r["extraction_confidence"] = 0.95
        n += 1
    return n


def main() -> int:
    if not CHECKS.exists():
        print("no checks file")
        return 0
    checks = {c["id"]: c for c in (json.loads(l) for l in CHECKS.open(encoding="utf-8") if l.strip())}
    total = 0
    for name in FILES:
        path = P / name
        rows = [json.loads(l) for l in path.open(encoding="utf-8") if l.strip()]
        n = apply(rows, checks)
        with path.open("w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        print(name, "checked rows applied:", n)
        total += n
    print("total applied", total, "of", len(checks), "checks")
    return 0


if __name__ == "__main__":
    sys.exit(main())
