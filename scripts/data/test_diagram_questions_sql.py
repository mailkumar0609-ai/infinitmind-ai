"""Tests for scripts/data/diagram_questions_sql.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from diagram_questions_sql import explanation, sql  # noqa: E402

r = {"id": "ncertfig-bio11-ch08-8.5-1", "chapter_id": "bio11-ch08", "stem_en": "Identify A's parts", "stem_hi": "पहचानिए", "answer": "C",
     "options": {"A": "w", "B": "x", "C": "y", "D": "z"}, "labels": {"A": "Matrix", "B": "Cristae", "C": "Outer membrane", "D": "Inner membrane"},
     "diagram_path": "ncert-dq/ncertfig-bio11-ch08-8.5-1.webp", "ncert_ref": "NCERT Biology Class 11, chapter 8, Figure 8.5", "caption": "Mitochondrion"}
s = sql([r])
assert "'draft'" in s and "on conflict (id) do nothing" in s and "in_current_syllabus" in s
assert "Identify A''s parts" in s  # quotes escaped
assert "'generated'" in s and "true" in s
assert explanation(r) == "As labelled in NCERT Biology Class 11, chapter 8, Figure 8.5 (Mitochondrion): A – Matrix, B – Cristae, C – Outer membrane, D – Inner membrane."
print("ok")
