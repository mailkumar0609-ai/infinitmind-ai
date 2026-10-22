"""Tests for exemplar.py. Run: python scripts/data/test_exemplar.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exemplar import EX_TO_CHAPTER, is_junk, parse_answers, parse_mcqs, problems_of  # noqa: E402

PAGE = """CHAPTER 8
CELL: THE UNIT OF LIFE
MULTIPLE CHOICE QUESTIONS
1.
Which one of these is not a eukaryote?
a.
Euglena
b.
Anabena
c.
Spirogyra
d.
Agaricus
2.
If the coding strand is:
5'  - A T G - 3', the RNA transcript is
a.
5' - A U G - 3'
2025-26
39
UNIT III: CELL: STRUCTURE AND FUNCTIONS
b,
5' - U A C - 3'
c.
5' - C A U - 3'
d.
5' - G U A - 3'
3.
The pH of human urine is approximately
a. 6.5 b. 7 c. 6 d. 7.5
4.
How many leaves?
a.
26
b.
1
c.
5
d.
30
VERY SHORT ANSWER TYPE QUESTIONS
1.
What is a vacuole?
"""


def test_parse_mcqs():
    qs = parse_mcqs(PAGE)
    assert [q["q_no"] for q in qs] == [1, 2, 3, 4]
    assert qs[0]["options"] == {"A": "Euglena", "B": "Anabena", "C": "Spirogyra", "D": "Agaricus"}
    assert qs[1]["stem"] == "If the coding strand is: 5' - A T G - 3', the RNA transcript is"  # base sequence kept
    assert qs[1]["options"]["B"] == "5' - U A C - 3'"  # "b," typo, page header skipped
    assert qs[2]["options"] == {"A": "6.5", "B": "7", "C": "6", "D": "7.5"}  # options on one line
    assert qs[3]["options"]["D"] == "30"  # number-only options are not page numbers
    print("ok test_parse_mcqs")


def test_answers_and_problems():
    key = parse_answers("CHAPTER 1 : THE LIVING WORLD\n1-a;\n2- c;\nCHAPTER 2 :BIOLOGICAL\n1-b\n12 -d\nCHAPTER 23\n20/04/2018")
    assert key == {1: {1: "A", 2: "C"}, 2: {1: "B", 12: "D"}}
    q = {"stem": "A cross between two tall plants gave dwarfs. Parents?", "options": {"A": "TT and Tt", "B": "Tt and Tt", "C": "TT and TT", "D": "Tt and tt"}}
    assert problems_of(q, "B") == []  # case matters
    assert "no official answer" in problems_of(q, None)
    fig = {"stem": "Identify the part labelled A in the figure given below", "options": q["options"]}
    assert "needs a figure" in problems_of(fig, "A")
    print("ok test_answers_and_problems")


def test_headers_and_mapping():
    assert is_junk("CELL : THE UNIT OF LIFE") and is_junk("BIOLOGY, EXEMPLAR PROBLEMS") and is_junk("39")
    assert not is_junk("5' - A U G A A U G - 3'") and not is_junk("Tt and tt")
    assert EX_TO_CHAPTER[11][13] == "bio11-ch11" and EX_TO_CHAPTER[11][11] == "bio11-x11"  # removed chapter
    assert len(EX_TO_CHAPTER[11]) == 22 and len(EX_TO_CHAPTER[12]) == 16
    print("ok test_headers_and_mapping")


if __name__ == "__main__":
    test_parse_mcqs()
    test_answers_and_problems()
    test_headers_and_mapping()
