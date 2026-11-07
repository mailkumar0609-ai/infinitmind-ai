"""python3 scripts/data/test_ai_links.py"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ai_links  # noqa: E402

with tempfile.TemporaryDirectory() as d:
    f = Path(d) / "question_lines_ai.jsonl"
    f.write_text("\n".join(json.dumps(r) for r in [
        {"question_id": "2015_q1", "line_id": "l1"},
        {"question_id": "2015_q2", "line_id": "l9"},
        {"question_id": "2016_q3", "line_id": "l2"},
    ]) + "\n")
    ai_links.AI_FILE = f
    got = ai_links.ai_links({"l1", "l2"}, already={"2016_q3"})
    assert [(r["question_id"], r["line_id"], r["source"]) for r in got] == [("2015_q1", "l1", "ai")], got
    ai_links.AI_FILE = Path(d) / "missing.jsonl"
    assert ai_links.ai_links({"l1"}) == []
print("ok")
