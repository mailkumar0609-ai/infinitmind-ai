"""Tests for openstax.py. Run: python scripts/data/test_openstax.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from openstax import map_chapters, module_blocks, passages  # noqa: E402

DOC = """<document xmlns="http://cnx.rice.edu/cnxml"><title>Photoelectric Effect</title><content>
<para id="a">Light ejects electrons from a metal surface when its frequency exceeds a threshold.</para>
<section id="s"><title>Energy</title><para id="b">The energy of a photon is <m:math xmlns:m="http://www.w3.org/1998/Math/MathML"><m:mrow><m:mi>E</m:mi><m:mo>=</m:mo><m:mfrac><m:mi>hc</m:mi><m:mi>λ</m:mi></m:mfrac></m:mrow></m:math> for every photon here.</para></section>
<section id="x" class="problems-exercises"><title>Problems</title><para id="c">Calculate the work function of sodium for the problem.</para></section>
</content></document>"""


def test_module_blocks():
    title, blocks = module_blocks(DOC)
    assert title == "Photoelectric Effect"
    assert [h for h, _ in blocks] == ["Photoelectric Effect", "Energy"]  # exercises left out
    assert "E=(hc)/(λ)" in blocks[1][1].replace(" ", "")


def test_passages_and_map():
    assert passages([("A", "x" * 40), ("A", "y" * 40), ("B", "z" * 40)], limit=100) == [("A", "x" * 40 + "\n" + "y" * 40), ("B", "z" * 40)]
    chunks = [("phy12-ch11", "photoelectric effect threshold frequency photon electrons metal work function"),
              ("phy12-ch11", "photon energy planck constant frequency"),
              ("phy11-ch04", "newton laws of motion force mass acceleration inertia")]
    out = map_chapters(["photon frequency threshold electrons emitted from metal photoelectric", "the history of art"], chunks)
    assert out[0][0] == "phy12-ch11" and out[1][0] is None
    print("ok test_openstax")


if __name__ == "__main__":
    test_module_blocks()
    test_passages_and_map()
