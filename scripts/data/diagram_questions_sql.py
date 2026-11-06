"""SQL that loads the NCERT-figure diagram questions (scripts/ncert/diagram_questions.py) as DRAFTS.

Safe to re-run: existing ids are left alone (an approved or checked question keeps its status). Only chapters in the
current syllabus are loaded. The night job (/api/agent/diagrams) then checks each one against its image.

usage: python3 scripts/data/diagram_questions_sql.py data/processed/ncert_diagram_questions.jsonl > out.sql
"""
from __future__ import annotations

import json
import sys


def lit(s: str | None) -> str:
    return "null" if s is None else "'" + s.replace("'", "''") + "'"


def explanation(r: dict) -> str:
    parts = ", ".join(f"{k} – {v}" for k, v in r["labels"].items())
    return f"As labelled in {r['ncert_ref']} ({r['caption']}): {parts}."


def sql(rows: list[dict]) -> str:
    out = ["begin;"]
    for r in rows:
        out.append(
            "insert into questions (id, source, subject_id, chapter_id, stem_en, stem_hi, style, answer, answer_source, explanation_en, "
            "ncert_ref, has_diagram, diagram_path, status) "
            f"select {lit(r['id'])}, 'generated', c.subject_id, c.id, {lit(r['stem_en'])}, {lit(r['stem_hi'])}, 'diagram', {lit(r['answer'])}, "
            f"'NCERT figure labels (read from the NCERT PDF)', {lit(explanation(r))}, {lit(r['ncert_ref'])}, true, {lit(r['diagram_path'])}, 'draft' "
            f"from chapters c where c.id = {lit(r['chapter_id'])} and c.in_current_syllabus on conflict (id) do nothing;"
        )
        vals = ", ".join(f"({lit(r['id'])}, '{k}', {lit(v)})" for k, v in r["options"].items())
        out.append(f"insert into question_options (question_id, label, text_en) select * from (values {vals}) v(q, l, t) where exists (select 1 from questions where id = {lit(r['id'])}) on conflict do nothing;")
    out.append("commit;")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    rows = [json.loads(l) for l in open(sys.argv[1], encoding="utf-8") if l.strip()]
    sys.stdout.write(sql(rows))
