"""Tests for the pure parts of scripts/ncert/diagram_questions.py (run: python3 scripts/ncert/test_diagram_questions.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from diagram_questions import usable, in_chapter, ocr_lines, has_letter_marks, is_term, match_options, merge_lines, pick_sets, single_options  # noqa: E402

# a label on two lines becomes one; a hyphen break is joined without a space
m = merge_lines([("Inner", (10, 10, 40, 20)), ("membrane", (8, 22, 50, 32)), ("Cris-", (100, 10, 130, 20)), ("tae", (100, 22, 120, 32)), ("Matrix", (10, 80, 40, 90))])
assert [t for t, _ in m] == ["Inner membrane", "Cristae", "Matrix"], m
assert m[0][1] == (8, 10, 50, 32)

# terms: words only, at most four, no numbers/units/panel marks
assert is_term("Outer membrane") and is_term("Bowman's capsule")
assert not is_term("300 mOsmolL") and not is_term("(a)") and not is_term("Figure") and not is_term("one two three four five")
assert has_letter_marks(["Matrix", "A", "x"]) and has_letter_marks(["(b)"]) and not has_letter_marks(["Matrix", "Ab"])

# sets: four labels each, disjoint; a name printed twice is never used
terms = [(f"Part{i}", (i * 10, (i % 3) * 50, i * 10 + 5, (i % 3) * 50 + 5)) for i in range(9)] + [("Twice", (0, 0, 1, 1)), ("Twice", (5, 5, 6, 6))]
sets = pick_sets(terms)
assert len(sets) == 2 and all(len(s) == 4 for s in sets)
assert not set(t for t, _ in sets[0]) & set(t for t, _ in sets[1])
assert all(t != "Twice" for s in sets for t, _ in s)
assert pick_sets(terms[:3]) == []

# match options: the true row is the key; four different rows; deterministic
names = ["Matrix", "Cristae", "Outer membrane", "Inner membrane"]
rows, key = match_options(names, 12345)
assert len(set(rows)) == 4
assert dict(zip("ABCD", rows))[key] == "A – Matrix, B – Cristae, C – Outer membrane, D – Inner membrane"
assert match_options(names, 12345) == (rows, key)
keys = {match_options(names, s)[1] for s in range(40)}
assert len(keys) >= 3  # the key is not always the same letter

# single: the asked part's real name is the key
opts, k = single_options(names, 2, 777)
assert dict(zip("ABCD", opts))[k] == "Outer membrane" and sorted(opts) == sorted(names)
# OCR: words grouped into lines with the weakest confidence; low-confidence lines dropped
tsv = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n" + "\n".join([
    "5\t1\t1\t1\t1\t1\t10\t20\t30\t10\t95\tOuter",
    "5\t1\t1\t1\t1\t2\t45\t20\t60\t10\t88\tintegument",
    "5\t1\t2\t1\t1\t1\t200\t90\t40\t10\t20\tx#",
])
lines = ocr_lines(tsv, 30)
assert lines == [("Outer integument", (10.0, 20.0, 105.0, 30.0), 88.0)], lines
assert in_chapter("Outer  integument", "the outer integument covers") and not in_chapter("0uter integument", "the outer integument covers")
assert not in_chapter("nfundibulum", "the infundibulum is") and not in_chapter("Spermat", "spermatid")
assert not is_term("membrane") and not is_term("that has") and not is_term("CITRIC ACID CYCLE") and is_term("PPLO")
assert not usable(["Seed coat", "Cotyledon", "Cotyledons", "Hilum"]) and usable(["Seed coat", "Cotyledon", "Hilum", "Radicle"])
print("ok")
