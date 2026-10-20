"""Run with:  python -m pytest scripts  (or)  python scripts/data/test_questions_to_sql.py"""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from questions_to_sql import build_sql, main, validate  # noqa: E402

SAMPLE = Path(__file__).resolve().parents[2] / "data" / "samples" / "sample_questions.jsonl"


def load():
    return [json.loads(l) for l in SAMPLE.read_text(encoding="utf-8").splitlines() if l.strip()]


def test_sample_is_valid():
    for n, q in enumerate(load(), 1):
        assert validate(q, n) == []


def test_status_rules_and_escaping():
    qs = load()
    qs[0]["stem_en"] = "It's a test"
    sql = build_sql(qs, all_draft=False)
    assert "'It''s a test'" in sql
    assert "'approved'" in sql  # clean question with an answer
    assert sql.count("'draft'") == 1  # the one needing review
    assert "draft" in build_sql(qs, all_draft=True) and "'approved'" not in build_sql(qs, all_draft=True)


def test_rejects_bad_records():
    bad = load()[0] | {"answer": "E", "options_en": {"A": "x", "B": "y", "C": "z"}}
    errs = validate(bad, 1)
    assert any("answer" in e for e in errs)
    assert any("options_en" in e for e in errs)


def test_cli_refuses_to_write_on_errors():
    with tempfile.TemporaryDirectory() as d:
        src = Path(d) / "bad.jsonl"
        src.write_text(json.dumps(load()[0] | {"subject": "maths"}) + "\n", encoding="utf-8")
        out = Path(d) / "out.sql"
        assert main([str(src), "--out", str(out)]) == 1
        assert not out.exists()


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
