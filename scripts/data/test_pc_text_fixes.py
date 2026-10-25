"""Tests for the Chemistry text repairs. Run: python scripts/data/test_pc_text_fixes.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exemplar_sections_pc import build  # noqa: E402
from ncert_sections_pc import unshift_line  # noqa: E402


def test_unshift_line():
    assert unshift_line("7hus the single outer shell electron of sodium would oFFuSied the eleFtrons") == \
        "Thus the single outer shell electron of sodium would occupied the electrons"
    assert unshift_line("WKH IRUPDWLRQ RI FRYDOHQW ERQGV LV H[SODLQHG").lower() == "the formation of covalent bonds is explained"
    assert unshift_line("7.2 KEPLER’S LAWS") == "7.2 KEPLER’S LAWS"  # numbers and real headings stay
    assert unshift_line("CH2Cl2 and H3PO4 react with PCl5 in SN2 reactions") == "CH2Cl2 and H3PO4 react with PCl5 in SN2 reactions"
    assert unshift_line("butan\x10\x14\x10ol") == "butan-1-ol"  # control characters are shifted digits / punctuation
    print("ok test_unshift_line")


def test_exemplar_sections():
    units = [{"book": "leep507", "kind": "exemplar", "text": f"Problem {i} about nitrogen"} for i in range(45)]
    units += [{"book": "keep511", "kind": "exercise", "text": "not exemplar"}]
    rows = build(units)
    assert [r["id"] for r in rows] == ["che12-x07-s7.1", "che12-x07-s7.2", "che12-x07-s7.3"], rows
    assert rows[0]["title"].endswith("problems 1-20") and rows[-1]["title"].endswith("problems 41-45")
    assert all(r["source"] == "ncert-exemplar" and r["words"] > 0 for r in rows)
    print("ok test_exemplar_sections")


def test_lab_sections():
    import tempfile
    from exemplar_sections_pc import lab_sections
    d = Path(tempfile.mkdtemp())
    (d / "README.md").write_text("# notes\nno sections here")
    (d / "lelm106.md").write_text("## Redox titrations\nKMnO4 is a self indicator.\n\n## Mohr's salt\nFe2+ to Fe3+.\n")
    rows = lab_sections([d / "lelm106.md", d / "README.md"])
    assert [r["id"] for r in rows] == ["che12-x17-s17.1", "che12-x17-s17.2"], rows
    assert rows[0]["title"] == "Practical chemistry: Redox titrations" and rows[0]["text"] == "KMnO4 is a self indicator."
    print("ok test_lab_sections")


if __name__ == "__main__":
    test_lab_sections()
    test_unshift_line()
    test_exemplar_sections()
