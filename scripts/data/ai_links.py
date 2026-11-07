"""AI-chosen question -> NCERT line links (app night job: src/lib/agent/linkServer.ts, linked_by 'ai'), exported weekly
by scripts/db/export_ai_links.mjs to data/processed/question_lines_ai.jsonl. They cover past questions the word linker
left unlinked (each link picked by one AI and confirmed by a second). The forecasts and line tiers read them next to
the word-linker links; a question already linked by the word linker keeps only those links (no double counting).
"""
from __future__ import annotations
import json
from pathlib import Path

P = Path(__file__).resolve().parents[2] / "data" / "processed"
AI_FILE = P / "question_lines_ai.jsonl"


def ai_links(known_lines: set[str] | dict, already: set[str] | None = None) -> list[dict]:
    """AI links to lines in `known_lines`, for questions not in `already` (questions the word linker linked)."""
    if not AI_FILE.exists():
        return []
    out = []
    for raw in AI_FILE.read_text(encoding="utf-8").splitlines():
        if not raw.strip():
            continue
        r = json.loads(raw)
        if r["line_id"] in known_lines and (already is None or r["question_id"] not in already):
            out.append({"question_id": r["question_id"], "line_id": r["line_id"], "score": None, "margin": None, "source": "ai"})
    return out
