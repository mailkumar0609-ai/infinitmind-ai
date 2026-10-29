"""Tests for exemplar_pc.py. Run: python scripts/data/test_exemplar_pc.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exemplar_pc import parse_answers_chemistry, parse_answers_physics, parse_mcqs, problems_of, split_options  # noqa: E402


def test_split_and_answers():
    assert split_options("(a) 45° (b) 90° (c) –45° (d) 180°", False) == ["(a) 45°", "(b) 90°", "(c) –45°", "(d) 180°"]
    assert split_options("(ii) only (iv)", True) == ["(ii) only (iv)"]  # not in order: kept whole
    assert parse_answers_physics("Chapter 4 4.1 (b) 4.2 (d) 4.11 (a), (c) 4.12 (b) and (d)") == {4: {1: "B", 2: "D"}}
    lines = [(t, False) for t in ["I. Multiple Choice Questions (Type-I)", "1.", "Q one here?", "(i)", "a", "(ii)", "b", "(iii)", "c", "(iv)", "d",
                                   "I. Multiple Choice Questions (Type-I)", "1. (iii)", "2. (i), (iv)", "II. Multiple Choice Questions (Type-II)"]]
    assert parse_answers_chemistry(lines) == {1: "C"}
    qs = parse_mcqs(lines, "chemistry", 2)
    assert len(qs) == 1 and qs[0]["stem"] == "Q one here?" and qs[0]["options"] == {"A": "a", "B": "b", "C": "c", "D": "d"}


def test_physics_and_formula_flag():
    lines = [("MCQ I", False), ("4.1 The angle between the two vectors is", False), ("(a) 45° (b) 90° (c) 60° (d) 180°", False),
             ("4.2 The value of g at height h is", True), ("(a) one (b) two (c) three (d) four", False), ("MCQ II", False)]
    qs = parse_mcqs(lines, "physics", 4)
    assert [q["q_no"] for q in qs] == [1, 2]
    assert problems_of(qs[0], "B") == []
    assert problems_of(qs[1], "A") == ["formula layout"]
    print("ok test_exemplar_pc")


if __name__ == "__main__":
    test_split_and_answers()
    test_physics_and_formula_flag()
