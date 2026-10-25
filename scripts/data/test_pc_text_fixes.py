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
    assert unshift_line("the pH of the solution and Kc for the reaction, Le Chatelier") == \
        "the pH of the solution and Kc for the reaction, Le Chatelier"  # real text is never decoded
    print("ok test_unshift_line")


def test_font_maps():
    from ncert_sections_pc import _shift, font_maps
    shifted = [[{"font": "AAA+Book", "text": "WKH IRUPDWLRQ RI FRYDOHQW ERQGV LV H[SODLQHG"}] for _ in range(25)]
    real = [[{"font": "BBB+Book", "text": "the pH of a buffer and Kc of the reaction, D and Si"}] for _ in range(25)]
    maps = font_maps(shifted + real)
    assert set(maps) == {"AAA+Book"}, maps  # the same face, but only the shifted subset is decoded
    assert _shift("tKXV D ch\x16 IRUPXODs bHU]LOLXV –oh", True) == "Thus a CH3 formulas Berzilius –OH"
    assert _shift("eleFtron 3air 96(35 1a&l \u00c1uorine", False) == "electron Pair VSEPR NaCl fluorine"
    from ncert_sections_pc import unshift_all
    rows = [{"text": "a strong base like NaOH; the propene SroSene"}]
    unshift_all(rows)
    assert rows[0]["text"] == "a strong base like NaOH; the propene propene", rows  # formulas are never decoded
    print("ok test_font_maps")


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


def test_symbol_font():
    m = ncert_sections_pc if 'ncert_sections_pc' in globals() else __import__('ncert_sections_pc')
    # plain Symbol subset without a Unicode map; Unicode-mapped look-alike capitals become Latin
    assert m.symbol_text('DW', False) == '∆Ω' and m.symbol_text('q', False) == 'θ' and m.symbol_text('4pe', False) == '4πε'
    assert m.symbol_text('∆Η', False) == '∆H' and m.symbol_text('B', False) == 'B' and m.symbol_text('çç', False) == '||'
    # shifted subset (Chemistry 11 units 8-9): 'V' = sigma, 'S' = pi
    lines = [[{'font': 'X+Symbol', 'text': 'V'}], [{'font': 'X+Symbol', 'text': 'S'}], [{'font': 'Y+Symbol', 'text': 'DW'}]]
    fonts = m.symbol_fonts(lines)
    assert fonts == {'X+Symbol': True, 'Y+Symbol': False}
    assert m.symbol_text('V', True) + m.symbol_text('S', True) == 'σπ'
    # fully shifted face: formulas mixing shifted small letters and raw capitals (Lassaigne's test)
    assert m._shift('nDscn \x0e \x15nD', True) == 'NaSCN + 2Na'
    assert m._shift('>)H\x0bcn\x0c', True) == '[Fe(CN)' and m._shift('IRUPXODs', True) == 'formulas'


if __name__ == "__main__":
    test_lab_sections()
    test_unshift_line()
    test_font_maps()
    test_exemplar_sections()
    test_symbol_font()
