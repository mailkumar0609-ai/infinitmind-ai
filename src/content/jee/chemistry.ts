import { r, type JeeNote } from "./types";

export const CHEMISTRY: JeeNote[] = [
  {
    chapterId: "che11-ch08",
    asks: "Counting isomers, ordering acids, bases and ions, and purification or analysis facts from NCERT. Main likes two-statement and number questions; Advanced uses these ideas inside reactions.",
    ideas: [
      {
        h: "Electron effects, in order of use",
        p: [
          "**Resonance** is usually stronger than **induction**; **hyperconjugation** counts the H atoms on the carbon next to the charge or double bond.",
          r`$-M$ groups ($\ce{-NO2}$, $\ce{-CN}$, $\ce{-CHO}$, $\ce{-COOH}$) pull electrons from ortho and para. $+M$ groups ($\ce{-OH}$, $\ce{-OR}$, $\ce{-NH2}$) push electrons there.`,
          r`A halogen pulls by induction and pushes by resonance: it slows the ring but still directs ortho and para.`,
          "An acid is stronger when its anion is steadier. Compare the anions, not the acids.",
        ],
      },
      {
        h: "Aromatic or not",
        p: [
          r`All four must hold: ring, flat, every ring atom has a p orbital, and $4n+2$ $\pi$ electrons.`,
          r`$4n$ electrons in a flat ring: antiaromatic, very unstable. Cyclooctatetraene avoids this by bending, so it is non-aromatic.`,
        ],
      },
      {
        h: "Counting isomers without missing any",
        p: [
          "Draw the carbon chains first, then place the group on each **different** carbon.",
          r`Stereoisomers: $2^n$ for $n$ different centres or double bonds. Two centres with the same groups give 3 (a pair and one meso form).`,
          "Read the question: “ignore stereoisomers” and “including stereoisomers” give different numbers.",
        ],
      },
      {
        h: "Estimation",
        p: [
          r`Kjeldahl: $\%\mathrm N=\frac{1.4\times\text{milliequivalents of acid used by }\ce{NH3}}{\text{mass in g}}$. It fails for nitro, azo and ring nitrogen.`,
          r`Carius: $\%\mathrm X=\frac{\text{atomic mass of X}}{\text{molar mass of AgX}}\times\frac{\text{mass of AgX}}{\text{mass of compound}}\times100$.`,
        ],
      },
    ],
    spot: [
      ["“optically active product”", "look for a carbon with four different groups after the reaction."],
      ["order of acid strength", "remove the proton, then compare how well each anion spreads its charge."],
      ["excess acid titrated back", "acid used by ammonia = total acid − acid left."],
      ["fractional distillation", "the vapour going up gets richer in the **lower** boiling liquid."],
    ],
    traps: [
      r`$\ce{H2SO4}$ has two acidic hydrogens: 1 mmol is 2 milliequivalents.`,
      "A ring with a charge can be aromatic. Count electrons after adding or removing the charge.",
      "Hyperconjugation needs a hydrogen on the next carbon. A carbon with no hydrogen gives none.",
    ],
    practice: [
      {
        id: "org-1", level: "main", kind: "num",
        q: r`How many isomers of $\ce{C4H10O}$, **including stereoisomers**, give hydrogen gas with sodium metal?`,
        key: [5, 5],
        sol: r`1. Only alcohols react with sodium; ethers do not.
2. The alcohols are butan-1-ol, butan-2-ol, 2-methylpropan-1-ol and 2-methylpropan-2-ol.
3. Butan-2-ol has one chiral carbon, so it counts as two.
4. Total $=1+2+1+1=5$.`,
      },
      {
        id: "org-2", level: "main", kind: "one",
        q: r`The correct order of acid strength is: (i) phenol, (ii) 4-nitrophenol, (iii) ethanol, (iv) ethanoic acid`,
        options: ["iv > ii > i > iii", "ii > iv > i > iii", "iv > i > ii > iii", "ii > i > iv > iii"], key: "A",
        sol: r`1. Ethanoate spreads its charge over two oxygen atoms: strongest here ($\mathrm{p}K_a\approx4.8$).
2. 4-Nitrophenoxide also puts the charge on the nitro group ($\approx7.1$).
3. Phenoxide spreads it over ring carbons only ($\approx10$).
4. Ethoxide cannot spread it ($\approx16$).`,
      },
      {
        id: "org-3", level: "advanced", kind: "multi",
        q: "Which of these are aromatic?",
        options: ["Cyclopentadienyl anion", "Cyclooctatetraene", "Cycloheptatrienyl cation", "Cyclopentadienyl cation"], key: "A,C",
        sol: r`1. Cyclopentadienyl anion: 4 from two double bonds + 2 from the charge $=6$. Aromatic.
2. Cyclooctatetraene has 8 and is not flat. Not aromatic.
3. Cycloheptatrienyl cation: 6 electrons and an empty p orbital. Aromatic.
4. Cyclopentadienyl cation has 4. Not aromatic.`,
      },
      {
        id: "org-4", level: "advanced", kind: "num",
        q: r`The ammonia from $0.70$ g of a compound (Kjeldahl's method) was passed into $50$ mL of $0.5$ M $\ce{H2SO4}$. The acid left over needed $60$ mL of $0.5$ M $\ce{NaOH}$. Find the percentage of nitrogen.`,
        key: [40, 40],
        sol: r`1. Acid taken: $50\times0.5\times2=50$ milliequivalents.
2. Acid left: $60\times0.5=30$. So ammonia used $20$ milliequivalents.
3. Nitrogen $=20\times14$ mg $=0.28$ g.
4. $\frac{0.28}{0.70}\times100=40\%$.`,
      },
    ],
  },
  {
    chapterId: "che12-ch05",
    asks: "Unpaired electrons, magnetic behaviour, colour and isomer counting in almost every paper, plus precipitation with silver nitrate. Advanced asks geometry, such as faces of an octahedron, and linkage isomers.",
    ideas: [
      {
        h: "From formula to unpaired electrons in four steps",
        p: [
          "Oxidation state of the metal, then its d electrons (remove 4s first), then strong or weak field, then fill the levels.",
          r`Weak to strong: $\ce{I-}$ < $\ce{Br-}$ < $\ce{Cl-}$ < $\ce{F-}$ < $\ce{OH-}$ < $\ce{C2O4^2-}$ < $\ce{H2O}$ < $\ce{NCS-}$ < $\ce{NH3}$ < $\ce{en}$ < $\ce{CN-}$ < $\ce{CO}$.`,
          r`$\ce{Co^3+}$ is low spin with nearly every ligand except $\ce{F-}$ (so $\ce{[Co(C2O4)3]^3-}$ and $\ce{[Co(H2O)6]^3+}$ are diamagnetic).`,
          r`$\mu=\sqrt{n(n+2)}$ BM.`,
        ],
      },
      {
        h: "Shape and splitting",
        p: [
          r`Octahedral: $t_{2g}$ at $-0.4\Delta_o$, $e_g$ at $+0.6\Delta_o$. Tetrahedral: $\Delta_t=\frac49\Delta_o$, so always high spin.`,
          r`Four ligands: $d^8$ with a strong ligand is square planar ($\ce{[Ni(CN)4]^2-}$); with a weak one tetrahedral ($\ce{[NiCl4]^2-}$). $\ce{[Ni(CO)4]}$ is $d^{10}$ and tetrahedral.`,
          r`$\ce{Pd^2+}$ and $\ce{Pt^2+}$ are square planar with all common ligands.`,
        ],
      },
      {
        h: "Counting isomers",
        p: [
          r`Octahedral: $\ce{MA4B2}$ gives 2 (cis, trans); $\ce{MA3B3}$ gives 2 (fac, mer); $\ce{M(AA)2B2}$ gives 3 (trans and a cis pair); $\ce{M(AA)3}$ gives 2.`,
          r`Square planar: $\ce{MA2B2}$ gives 2; $\ce{MABCD}$ gives 3; an unsymmetrical chelate with two different ligands gives 2.`,
          r`Multiply by 2 for each ligand that can bind in two ways: $\ce{NO2-}$, $\ce{NCS-}$, $\ce{CN-}$.`,
          "Only what is **outside** the bracket gives ions in water.",
        ],
      },
    ],
    spot: [
      [r`“excess $\ce{AgNO3}$”`, "count only the chloride outside the bracket."],
      ["“number of paramagnetic complexes”", "make a row for each: state, d count, field, unpaired."],
      ["“two Cl at the corners of a face”", r`an octahedral face takes one corner from each axis. Trans atoms never share a face.`],
      ["compare wavelength absorbed", r`stronger field, larger $\Delta$, shorter wavelength.`],
    ],
    traps: [
      r`$\ce{NO}$, $\ce{CO}$ and $\ce{NH3}$ are neutral when you find the oxidation state (take $\ce{NO}$ as $\ce{NO+}$ in the brown ring complex).`,
      r`A mirror-image pair counts as two isomers only if the question counts optical isomers.`,
      r`In calculations of CFSE, add pairing energy only for the **extra** pairs.`,
    ],
    practice: [
      {
        id: "coo-1", level: "main", kind: "num",
        q: r`Find the total number of unpaired electrons in $\ce{[Fe(H2O)6]^3+}$, $\ce{[Fe(CN)6]^3-}$, $\ce{[CoF6]^3-}$ and $\ce{[Co(NH3)6]^3+}$ taken together.`,
        key: [10, 10],
        sol: r`1. $\ce{Fe^3+}$ is $d^5$: weak field gives 5, strong field gives 1.
2. $\ce{Co^3+}$ is $d^6$: with $\ce{F-}$ it gives 4, with $\ce{NH3}$ it gives 0.
3. Total $=5+1+4+0=10$.`,
      },
      {
        id: "coo-2", level: "main", kind: "one",
        q: r`Ignoring pairing energy, which complex has the greatest crystal field stabilisation in units of its own $\Delta_o$?`,
        options: [r`$\ce{[Fe(H2O)6]^3+}$`, r`$\ce{[Cr(H2O)6]^3+}$`, r`$\ce{[Co(NH3)6]^3+}$`, r`$\ce{[Ni(H2O)6]^2+}$`], key: "C",
        sol: r`1. $\ce{Fe^3+}$, $d^5$ weak: $3(-0.4)+2(0.6)=0$.
2. $\ce{Cr^3+}$, $d^3$: $3(-0.4)=-1.2$.
3. $\ce{Co^3+}$, $d^6$ strong: $6(-0.4)=-2.4$.
4. $\ce{Ni^2+}$, $d^8$: $6(-0.4)+2(0.6)=-1.2$.
The third is the greatest.`,
      },
      {
        id: "coo-3", level: "advanced", kind: "multi",
        q: "Which statements are true?",
        options: [r`$\ce{[Co(en)2Cl2]+}$ has three stereoisomers`, r`trans-$\ce{[Co(en)2Cl2]+}$ is optically active`, r`Both forms of $\ce{[Co(NH3)3Cl3]}$ are optically inactive`, r`$\ce{[Co(en)3]^3+}$ has cis and trans forms`], key: "A,C",
        sol: r`1. $\ce{[Co(en)2Cl2]+}$: one trans form and a mirror-image pair of cis forms, so three. **A** is true.
2. The trans form has a mirror plane. **B** is false.
3. fac and mer both have mirror planes. **C** is true.
4. $\ce{[Co(en)3]^3+}$ has only one arrangement, as a mirror-image pair. **D** is false.`,
      },
      {
        id: "coo-4", level: "advanced", kind: "num",
        q: r`$2.505$ g of the compound $\ce{CoCl3.5NH3}$ (molar mass $250.5$) is dissolved in water and treated with excess $\ce{AgNO3}$. What mass of $\ce{AgCl}$ (molar mass $143.5$) is formed, in g?`,
        key: [2.86, 2.88],
        sol: r`1. Cobalt has coordination number 6, so the compound is $\ce{[Co(NH3)5Cl]Cl2}$.
2. Two chlorides per formula are free. Moles $=\frac{2.505}{250.5}=0.01$.
3. $\ce{AgCl}=0.02\times143.5=2.87$ g.`,
      },
    ],
  },
  {
    chapterId: "che11-ch05",
    asks: "Work in one or several steps, Hess's law, entropy and free energy. Advanced likes to compare paths (reversible with irreversible) and to minimise the work.",
    ideas: [
      {
        h: "Work: read the path",
        p: [
          r`$w=-P_{ext}\,\Delta V$ for a constant outside pressure. Free expansion: $w=0$.`,
          r`Reversible isothermal: $w=-nRT\ln\frac{V_2}{V_1}=-nRT\ln\frac{P_1}{P_2}$.`,
          r`Isothermal against the final pressure: $w=-nRT\left(1-\frac{P_2}{P_1}\right)$.`,
          "Expansion: the reversible path gives the most work. Compression: the reversible path costs the least. More steps bring you closer to it.",
        ],
      },
      {
        h: "State functions do not care about the path",
        p: [
          r`Ideal gas, any process: $\Delta U=nC_V\Delta T$ and $\Delta H=nC_P\Delta T$. Same temperature means both are $0$.`,
          r`Reactions: $\Delta H=\Delta U+\Delta n_gRT$. Count only gases.`,
          r`$\Delta H=\sum\Delta_fH(\text{products})-\sum\Delta_fH(\text{reactants})=\sum BE(\text{broken})-\sum BE(\text{formed})$.`,
          r`$\Delta S=nC_V\ln\frac{T_2}{T_1}+nR\ln\frac{V_2}{V_1}$ for an ideal gas, whatever the real path was.`,
        ],
      },
      {
        h: "Will it happen?",
        p: [
          r`$\Delta G=\Delta H-T\Delta S$ at constant $T,P$; negative means spontaneous. $\Delta G^\circ=-RT\ln K=-nFE^\circ$.`,
          r`Cross-over temperature: $T=\frac{\Delta H}{\Delta S}$. Change kJ to J first.`,
          r`$\Delta S_{total}>0$ for every real process; $0$ only for a reversible one.`,
        ],
      },
      {
        h: "Adiabatic",
        p: [
          r`$q=0$, so $w=nC_V(T_2-T_1)$ for both kinds.`,
          r`Reversible only: $TV^{\gamma-1}$ and $PV^\gamma$ are constant.`,
          r`Irreversible: make $nC_V(T_2-T_1)=-P_{ext}(V_2-V_1)$ and solve for $T_2$.`,
        ],
      },
    ],
    spot: [
      ["“stops when the pressures are equal”", r`the final gas pressure is $P_{ext}$; write the volumes as $\frac{nRT}P$.`],
      ["a middle pressure to choose", r`two steps are best when $P=\sqrt{P_1P_2}$.`],
      ["“irreversible adiabatic”", r`do not use $PV^\gamma$. Use the energy balance.`],
      ["electrolysis or combustion work", r`$|w|=\Delta n_gRT$.`],
    ],
    traps: [
      r`In chemistry $w$ is work done **on** the gas. Read the sign the question wants.`,
      r`$\Delta H-\Delta U$ with liquid water: do not count $\ce{H2O(l)}$.`,
      r`Entropy of the system can rise with $q=0$ (free expansion). $\Delta S=\frac qT$ needs the reversible heat.`,
    ],
    practice: [
      {
        id: "thr-1", level: "main", kind: "num",
        q: r`$2$ mol of an ideal gas at $300$ K expands at constant temperature from $10$ bar against a constant outside pressure of $2$ bar until the pressures are equal. Find the work done **by** the gas in kJ. ($R=8.314\ \mathrm{J\,K^{-1}mol^{-1}}$)`,
        key: [3.95, 4.03],
        sol: r`1. $|w|=P_{ext}(V_2-V_1)=nRT\left(1-\frac{P_2}{P_1}\right)$.
2. $=2\times8.314\times300\times0.8=3991$ J.
3. About $3.99$ kJ.`,
      },
      {
        id: "thr-2", level: "main", kind: "one",
        q: r`For $\ce{C6H6(l) + 15/2 O2(g) -> 6CO2(g) + 3H2O(l)}$ at $298$ K, $\Delta H-\Delta U$ is about`,
        options: [r`$+3.7$ kJ`, r`$-3.7$ kJ`, r`$-1.2$ kJ`, r`$+3.8$ kJ`], key: "B",
        sol: r`1. Only gases count: $\Delta n_g=6-7.5=-1.5$.
2. $\Delta n_gRT=-1.5\times8.314\times298=-3716$ J, about $-3.7$ kJ.`,
      },
      {
        id: "thr-3", level: "advanced", kind: "multi",
        q: r`An ideal gas in an insulated vessel expands into a vacuum from $V_1$ to $V_2$. Which statements are true?`,
        options: ["Its temperature does not change", "$q=0$ and $w=0$", "The entropy of the gas does not change", r`The entropy of the gas changes by $nR\ln\frac{V_2}{V_1}$`], key: "A,B,D",
        sol: r`1. Insulated: $q=0$. Vacuum: $P_{ext}=0$, so $w=0$. **B** is true.
2. $\Delta U=0$, so the temperature stays the same. **A** is true.
3. Entropy is a state function. Use a reversible isothermal path between the same states: $\Delta S=nR\ln\frac{V_2}{V_1}>0$. **D** is true and **C** is false.`,
      },
      {
        id: "thr-4", level: "advanced", kind: "num",
        q: r`$1$ mol of a monatomic ideal gas at $300$ K and $5$ bar expands adiabatically against a constant outside pressure of $1$ bar until the pressures are equal. Find the final temperature in K.`,
        key: [204, 204],
        sol: r`1. $q=0$: $\frac32R(T_2-300)=-P_{ext}(V_2-V_1)$.
2. $P_{ext}V_2=RT_2$ and $P_{ext}V_1=\frac{R\cdot300}5=60R$.
3. $1.5T_2-450=-T_2+60$.
4. $T_2=\frac{510}{2.5}=204$ K.
**Trap:** the reversible formula would give about $158$ K.`,
      },
    ],
  },
];
