import { describe, expect, it } from "vitest";
import { analyseSmiles } from "./smiles";

const f = (s: string) => analyseSmiles(s)!;

describe("analyseSmiles", () => {
  it("ethanol", () => expect(f("CCO")).toMatchObject({ formula: "C2H6O", sigma: 8, pi: 0, sp3: 2, unsaturation: 0 }));
  it("acetic acid", () => expect(f("CC(=O)O")).toMatchObject({ formula: "C2H4O2", sigma: 7, pi: 1, sp2: 1, sp3: 1, unsaturation: 1 }));
  it("ethyne and propyne", () => {
    expect(f("C#C")).toMatchObject({ formula: "C2H2", sigma: 3, pi: 2, sp: 2, unsaturation: 2 });
    expect(f("CC#C")).toMatchObject({ formula: "C3H4", sp: 2, sp3: 1 });
  });
  it("benzene, Kekulé and aromatic forms agree", () => {
    for (const s of ["c1ccccc1", "C1=CC=CC=C1"]) expect(f(s)).toMatchObject({ formula: "C6H6", sigma: 12, pi: 3, sp2: 6, rings: 1, unsaturation: 4 });
  });
  it("toluene, phenol, naphthalene, pyridine, pyrrole", () => {
    expect(f("Cc1ccccc1").formula).toBe("C7H8");
    expect(f("Oc1ccccc1").formula).toBe("C6H6O");
    expect(f("c1ccc2ccccc2c1")).toMatchObject({ formula: "C10H8", pi: 5, rings: 2 });
    expect(f("c1ccncc1").formula).toBe("C5H5N");
    expect(f("c1cc[nH]c1")).toMatchObject({ formula: "C4H5N", pi: 2 });
  });
  it("chloro compounds, branches and rings", () => {
    expect(f("ClC(Cl)Cl").formula).toBe("CHCl3");
    expect(f("CC(C)(C)Br").formula).toBe("C4H9Br");
    expect(f("C1CCCCC1")).toMatchObject({ formula: "C6H12", rings: 1, unsaturation: 1 });
    expect(f("C=C=C")).toMatchObject({ sp: 1, sp2: 2, formula: "C3H4" });
  });
  it("counts chiral carbons", () => {
    expect(f("CC(O)C(=O)O").chiral).toBe(1); // lactic acid
    expect(f("CC(O)C(O)C").chiral).toBe(2);
    expect(f("OC(=O)C(N)CC(=O)O").chiral).toBe(1);
    for (const s of ["CCO", "CC(C)O", "C(Cl)(Cl)Br", "c1ccccc1", "OC(O)C(O)=O"]) expect(f(s).chiral).toBe(0);
    expect(f("C1CCC(C)CC1").chiral).toBe(0); // symmetric ring
    expect(f("CC(Cl)(Br)F").chiral).toBe(1);
  });
  it("finds cis-trans double bonds", () => {
    expect(f("CC=CC").ez).toBe(1);
    expect(f("C=CC").ez).toBe(0);
    expect(f("CC=C(C)C").ez).toBe(0);
    expect(f("CC=CC=CC").ez).toBe(2);
    expect(f("C1CC=CCC1").ez).toBe(0);
  });
  it("rejects impossible or broken structures", () => {
    for (const s of ["C(C)(C)(C)(C)C", "CC(", "C1CC", "CX", "O(C)(C)C", "", "CC.O", "C=", "F=C"]) expect(analyseSmiles(s)).toBeNull();
  });
});
