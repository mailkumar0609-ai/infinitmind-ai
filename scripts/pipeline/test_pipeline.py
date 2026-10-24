"""Tests for run_pipeline.py gates. Run: python scripts/pipeline/test_pipeline.py"""
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_pipeline import gates, line_version  # noqa: E402

GOOD = {
    "ok": True,
    "counts": {"links": 1400, "lines": 6900, "cards": 1100, "physics_lines": 9000, "chemistry_lines": 8000,
               "physics_links": 1600, "chemistry_links": 1300},
    "models": {
        "line": {"rows": 6900, "target_year": 2027, "metrics": {"coverage": 0.41, "section_baseline": 0.32}},
        "section": {"rows": 379, "target_year": 2027, "metrics": {"coverage": 0.44}},
        "concept": {"rows": 120, "target_year": 2027, "metrics": {"brier": 0.219, "recall": 0.39}},
    },
}
for _s, _n in (("physics", 9000), ("chemistry", 8000)):
    GOOD["models"][f"{_s}_line"] = {"rows": _n, "target_year": 2027, "metrics": {"coverage": 0.3, "section_baseline": 0.25}}
    GOOD["models"][f"{_s}_section"] = {"rows": 300, "target_year": 2027, "metrics": {"coverage": 0.4}}
    GOOD["models"][f"{_s}_concept"] = {"rows": 90, "target_year": 2027, "metrics": {"brier": 0.2, "recall": 0.4}}


def failed(report, last):
    return [g["name"] for g in gates(report, last) if not g["ok"]]


def test_good_run_passes():
    assert failed(copy.deepcopy(GOOD), GOOD) == []
    assert failed(copy.deepcopy(GOOD), None) == []
    print("ok test_good_run_passes")


def test_broken_data_is_stopped():
    r = copy.deepcopy(GOOD)
    r["counts"]["links"] = 300  # e.g. a file went missing
    r["models"]["section"]["metrics"]["coverage"] = 0.30  # accuracy collapsed
    r["models"]["concept"]["target_year"] = 2026  # one model forecasting the wrong year
    r["models"]["line"]["metrics"]["coverage"] = 0.30  # worse than plain section ranking
    names = failed(r, GOOD)
    for n in ("links did not collapse", "section accuracy held", "forecasts are for the next exam",
              "line ranking beats section ranking", "line accuracy held"):
        assert n in names, (n, names)
    print("ok test_broken_data_is_stopped")


def test_subjects_are_gated():
    """Physics / Chemistry models are gated like Biology; a first run of a subject has nothing to compare with."""
    r = copy.deepcopy(GOOD)
    r["models"]["physics_line"]["rows"] = 10  # reading order lost most Physics lines
    r["models"]["chemistry_concept"]["metrics"]["brier"] = 0.5
    names = failed(r, GOOD)
    assert "one physics_reading-order row per NCERT line" in names, names
    assert "chemistry_concept calibration held" in names, names
    old = copy.deepcopy(GOOD)
    for k in [k for k in old["models"] if k.startswith(("physics", "chemistry"))]:
        del old["models"][k]
    assert failed(copy.deepcopy(GOOD), old) == []
    print("ok test_subjects_are_gated")


def test_line_version():
    assert line_version((1, 0.25, 2)) == "line-mix-v1"
    assert line_version((2, 0.5, 1)) == "line-mix-2-0.5-1"
    assert line_version((1, 0.25, 2, 0)) == "line-mix-v1"  # book weight 0 keeps the old name
    assert line_version((0.25, 0, 0, 0.1), "physics") == "line-mix-0.25-0-0-book0.1-physics"
    print("ok test_line_version")


if __name__ == "__main__":
    test_good_run_passes()
    test_broken_data_is_stopped()
    test_subjects_are_gated()
    test_line_version()
