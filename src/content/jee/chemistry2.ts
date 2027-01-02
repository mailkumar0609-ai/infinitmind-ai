import { multi, note, num, one, r, type JeeNote } from "./types";

export const CHEMISTRY2: JeeNote[] = [
  note("che11-ch01", "Limiting reagent, concentration units and finding a formula from combustion data.",
    [["Mole work", r`Moles $=\frac{m}{M}=\frac{V}{22.4}$ (gas at STP, 1 atm) $=MV_{(L)}$.`, r`Limiting reagent: divide the moles by the coefficient; the smallest decides.`, r`Empirical formula: moles of each element, divided by the smallest.`],
      ["Concentration", r`$M=\frac{10\,\rho\,w\%}{M_B}$ ($\rho$ in g/mL). $m=\frac{1000M}{1000\rho-MM_B}$.`, r`Mixing: $M=\frac{M_1V_1+M_2V_2}{V_1+V_2}$. ppm $=$ mg per kg.`]],
    [["“excess reagent left”", "find what the limiting one uses."], [r`combustion gives $\ce{CO2}$ and $\ce{H2O}$`, "C from CO₂, H from water, O by difference."], ["a chain of reactions", "follow one atom from start to end."]],
    ["Molarity changes with temperature; molality does not.", "Percentage yield multiplies at every step."],
    [num("bas-1", "main", r`$28$ g of $\ce{N2}$ and $9$ g of $\ce{H2}$ react fully to form $\ce{NH3}$. Find the mass of ammonia in g.`, 34, r`1. $\ce{N2 + 3H2 -> 2NH3}$. $\ce{N2}$: $1$ mol. $\ce{H2}$: $4.5$ mol, more than the $3$ needed.
2. $\ce{N2}$ is limiting: $2$ mol $\ce{NH3}=34$ g.`),
      num("bas-2", "advanced", r`$0.46$ g of a compound of C, H and O gives $0.88$ g $\ce{CO2}$ and $0.54$ g $\ce{H2O}$ on burning. Find its empirical formula mass.`, 46, r`1. C: $\frac{0.88}{44}=0.02$ mol ($0.24$ g). H: $\frac{0.54}{18}\times2=0.06$ mol ($0.06$ g).
2. O: $0.46-0.30=0.16$ g $=0.01$ mol.
3. $\ce{C2H6O}$: mass $46$.`)]),
  note("che11-ch02", "Quantum numbers, nodes, and hydrogen-like spectra.",
    [["Orbitals", r`Radial nodes $=n-l-1$, angular nodes $=l$, total $n-1$.`, r`Number of orbitals in a shell $n^2$, electrons $2n^2$. Orbital angular momentum $\sqrt{l(l+1)}\frac h{2\pi}$.`, r`Order of filling: $n+l$, then $n$. Exceptions: $\ce{Cr}$ $3d^54s^1$, $\ce{Cu}$ $3d^{10}4s^1$.`],
      ["Energy", r`$E_n=-13.6\frac{Z^2}{n^2}$ eV; $r_n=0.529\frac{n^2}Z$ Å.`, r`$\frac1\lambda=RZ^2\left(\frac1{n_1^2}-\frac1{n_2^2}\right)$. de Broglie $\lambda=\frac hp$; $\Delta x\,\Delta p\ge\frac h{4\pi}$.`]],
    [["a radial graph", "count the zeros (not at the nucleus or infinity)."], ["He⁺ line equal to an H line", r`$\frac{n}{Z}$ must match.`], ["set of quantum numbers allowed?", r`$l<n$, $|m|\le l$.`]],
    ["In hydrogen, 2s and 2p have the same energy. In other atoms they do not.", "Removing electrons from a d-block atom starts with 4s."],
    [num("atm-1", "main", r`Find the total number of radial nodes in one $3p$, one $4d$ and one $5s$ orbital.`, 6, r`1. Radial nodes $=n-l-1$.
2. $3p$: $1$; $4d$: $1$; $5s$: $4$. Total $6$.`),
      num("atm-2", "advanced", r`The $4\to2$ line of $\ce{He+}$ has the same wavelength as the $n_2\to n_1$ line of hydrogen. Find $n_1+n_2$.`, 3, r`1. $\ce{He+}$: $4R\left(\frac14-\frac1{16}\right)=R\left(1-\frac14\right)$.
2. That is $2\to1$ in hydrogen. The sum is $3$.`)]),
  note("che11-ch03", "Order of size, ionisation energy and electron gain, with the known exceptions.",
    [["Trends", "Across a period: size falls, ionisation energy and electronegativity rise. Down a group: the reverse.", r`Same number of electrons: more protons, smaller ion: $\ce{N^3-}$ > $\ce{O^2-}$ > $\ce{F-}$ > $\ce{Na+}$ > $\ce{Mg^2+}$.`],
      ["Exceptions to remember", r`First ionisation: $\ce{Be > B}$, $\ce{N > O}$.`, r`Electron gain: $\ce{Cl > F}$ and $\ce{S > O}$ (small atoms repel the new electron).`, r`$\ce{Ga}$ is about as small as $\ce{Al}$ (poor shielding by d electrons); $4d$ and $5d$ partners are nearly equal ($\ce{Zr}$, $\ce{Hf}$).`, r`A big jump between two ionisation energies shows the number of outer electrons.`]],
    [["second ionisation energy", "write the ion first. Alkali metals jump to the top."], ["acidic or basic oxide", "right side acidic, left side basic; Al₂O₃, ZnO, SnO, PbO react with both."]],
    ["Electron gain enthalpy of noble gases is positive.", "Metallic radius and van der Waals radius are not comparable."],
    [one("per-1", "main", "The correct order of ionic radius is", [r`$\ce{N^3-}$ > $\ce{O^2-}$ > $\ce{F-}$ > $\ce{Na+}$`, r`$\ce{Na+}$ > $\ce{F-}$ > $\ce{O^2-}$ > $\ce{N^3-}$`, r`$\ce{O^2-}$ > $\ce{N^3-}$ > $\ce{F-}$ > $\ce{Na+}$`, r`$\ce{N^3-}$ > $\ce{O^2-}$ > $\ce{Na+}$ > $\ce{F-}$`], "A", r`1. All have 10 electrons.
2. Protons: 7, 8, 9, 11. More protons pull the same cloud closer.
3. So the size falls from $\ce{N^3-}$ to $\ce{Na+}$.`),
      multi("per-2", "advanced", "Which statements are true?", ["The first ionisation energy of N is greater than that of O", "Cl releases more energy than F when it gains an electron", "The atomic radius of Ga is much greater than that of Al", "The second ionisation energy of Na is greater than that of Mg"], "A,B,D", r`1. N has a half-filled $2p$ set. **A** is true.
2. F is very small, so the new electron is repelled. **B** is true.
3. Ten $3d$ electrons shield poorly, so Ga is not larger than Al. **C** is false.
4. $\ce{Na+}$ has a noble gas core. **D** is true.`)]),
  note("che11-ch04", "Shape, dipole moment and bond order from molecular orbitals. One or two questions each paper.",
    [["Shape", r`Steric number $=\frac12(V+M-c+a)$: 2 linear, 3 flat triangle, 4 tetrahedron, 5 trigonal bipyramid, 6 octahedron.`, r`Lone pairs take the equatorial places in 5: $\ce{SF4}$ see-saw, $\ce{ClF3}$ T, $\ce{XeF2}$ linear. In 6: $\ce{XeF4}$ flat square.`, r`Repulsion: lone–lone > lone–bond > bond–bond.`],
      ["Molecular orbitals", r`Bond order $=\frac{N_b-N_a}2$. Up to $\ce{N2}$ the $\pi_{2p}$ levels lie below $\sigma_{2p}$.`, r`$\ce{O2}$ has 2 unpaired electrons. Order of bond length: $\ce{O2+ < O2 < O2- < O2^2-}$.`],
      ["Polarity and ions", r`The dipole is zero when equal bonds cancel: $\ce{BF3}$, $\ce{CO2}$, $\ce{CCl4}$, $\ce{PF5}$, $\ce{SF6}$, $\ce{XeF4}$. $\ce{NH3}$ has a larger dipole than $\ce{NF3}$.`, r`Fajans: small cation, large anion, high charge give more covalent character.`]],
    [["same shape or same number of electrons", "count electrons first."], ["compare bond angles", "first hybridisation, then lone pairs, then the size and pull of the outer atoms."]],
    [r`$\ce{PCl5}$ has two bond lengths; $\ce{SF6}$ has one.`, "Hydrogen bonds change boiling points, not bond strengths inside the molecule."],
    [num("bon-1", "main", r`How many of these have zero dipole moment: $\ce{BF3}$, $\ce{NH3}$, $\ce{CO2}$, $\ce{SF4}$, $\ce{XeF4}$, $\ce{H2O}$, $\ce{CCl4}$?`, 4, r`1. Equal bonds cancel in $\ce{BF3}$, $\ce{CO2}$, $\ce{XeF4}$ and $\ce{CCl4}$.
2. $\ce{NH3}$, $\ce{SF4}$ and $\ce{H2O}$ have lone pairs that leave a dipole.
3. Four.`),
      num("bon-2", "advanced", r`Find the sum of the bond orders of $\ce{O2+}$, $\ce{O2}$, $\ce{O2-}$ and $\ce{O2^2-}$.`, 7, r`1. $\ce{O2}$: $\frac{10-6}2=2$.
2. Each electron added goes to an antibonding level and lowers the order by $\frac12$: $\ce{O2-}$ $1.5$, $\ce{O2^2-}$ $1$. $\ce{O2+}$ has $2.5$.
3. Sum $=7$.`)]),
  note("che11-ch06", "Equilibrium constants, buffers, hydrolysis and solubility. Two questions in many papers.",
    [["Gas equilibrium", r`$K_p=K_c(RT)^{\Delta n}$. Reverse: $\frac1K$; multiply the equation by $n$: $K^n$; add equations: multiply the $K$s.`, r`$Q<K$: forward. $\Delta G^\circ=-RT\ln K$.`, r`Inert gas: no change at constant volume; at constant pressure it moves to the side with more gas.`],
      ["Acids, buffers and salts", r`Weak acid: $[\ce{H+}]=\sqrt{K_aC}$ when $\alpha$ is small. $K_aK_b=K_w$.`, r`Buffer: $pH=pK_a+\log\frac{[\text{salt}]}{[\text{acid}]}$. Half neutralised: $pH=pK_a$.`, r`Salt of weak acid and strong base: $pH=7+\frac12(pK_a+\log C)$.`],
      ["Solubility", r`$\ce{A_xB_y}$: $K_{sp}=x^xy^ys^{x+y}$. With a common ion, put in its full concentration.`, r`Precipitate forms when $Q>K_{sp}$.`]],
    [["acid and base mixed", "subtract millimoles first, then decide: buffer, salt or excess."], [r`very dilute acid ($10^{-8}$ M)`, "add the ions of water."], ["degree of dissociation from density", r`$\alpha=\frac{D-d}{(n-1)d}$.`]],
    ["Use the total volume after mixing.", "K changes only with temperature."],
    [num("equ-1", "main", r`$100$ mL of $0.1$ M acetic acid ($pK_a=4.74$) is mixed with $50$ mL of $0.1$ M $\ce{NaOH}$. Find the pH.`, 4.74, r`1. Acid $10$ mmol, base $5$ mmol.
2. Left: $5$ mmol acid and $5$ mmol salt: a buffer.
3. $pH=4.74+\log1=4.74$.`),
      num("equ-2", "advanced", r`$K_{sp}$ of $\ce{Ag2CrO4}$ is $4\times10^{-12}$. Its solubility in $0.1$ M $\ce{K2CrO4}$ is $x\times10^{-6}$ M. Find $x$ to one decimal place.`, [3.1, 3.2], r`1. $(2s)^2(0.1)=4\times10^{-12}$.
2. $s^2=10^{-11}$, so $s=3.16\times10^{-6}$ M.`)]),
  note("che11-ch07", "Oxidation numbers, n-factor and titrations with permanganate or dichromate.",
    [["n-factor", r`Equivalents of oxidant $=$ equivalents of reductant: $n_1M_1V_1=n_2M_2V_2$.`, r`$\ce{KMnO4}$: 5 in acid, 3 in neutral, 1 in strong base. $\ce{K2Cr2O7}$: 6.`, r`$\ce{FeSO4}$: 1. $\ce{H2C2O4}$: 2. $\ce{FeC2O4}$: 3 (both parts react). $\ce{Na2S2O3}$ with iodine: 1.`],
      ["Special oxidation numbers", r`$\ce{CrO5}$: Cr $+6$ (peroxide links). $\ce{H2SO5}$, $\ce{H2S2O8}$: S $+6$. $\ce{Fe3O4}$: mean $\frac83$. $\ce{OF2}$: O $+2$.`, r`Disproportionation: one element goes up and down together, as in $\ce{Cl2 + 2OH- -> Cl- + OCl- + H2O}$.`]],
    [["iodine set free, then thiosulphate", r`equivalents of the oxidant $=$ equivalents of thiosulphate.`], ["balance in base", r`balance in acid, then add $\ce{OH-}$ to both sides.`]],
    ["The n-factor belongs to the reaction, not to the substance.", "An element in its highest state cannot be a reducing agent."],
    [num("red-1", "main", r`What volume in mL of $0.02$ M $\ce{KMnO4}$ (acid solution) reacts with $20$ mL of $0.1$ M $\ce{FeSO4}$?`, 20, r`1. $5\times0.02\times V=1\times0.1\times20$.
2. $V=20$ mL.`),
      num("red-2", "advanced", r`How many moles of $\ce{KMnO4}$ in acid are needed to oxidise $1$ mol of $\ce{FeC2O4}$ completely?`, 0.6, r`1. $\ce{Fe^2+ -> Fe^3+}$ gives 1 electron; $\ce{C2O4^2- -> 2CO2}$ gives 2. Total 3.
2. $\ce{KMnO4}$ takes 5: $\frac35=0.6$ mol.`)]),
  note("che11-ch09", "Addition rules, ozonolysis backwards, and directing effects in benzene.",
    [["Alkenes and alkynes", r`$\ce{HX}$: Markovnikov, through the steadier cation (watch for shifts). $\ce{HBr}$ with peroxide: anti-Markovnikov.`, r`$\ce{Br2}$: anti addition. Cold $\ce{KMnO4}$, $\ce{OsO4}$: syn diol. $\ce{BH3}$ then $\ce{H2O2/OH-}$: syn, water added anti-Markovnikov.`, r`Alkyne: Lindlar gives cis, $\ce{Na}$ in liquid $\ce{NH3}$ gives trans. Water with $\ce{Hg^2+}$: ketone (ethyne gives ethanal).`, r`Ozonolysis: cut the double bond and put $\ce{=O}$ on both ends.`],
      ["Benzene", r`Electrophile replaces H. Activating groups: ortho and para. $\ce{-NO2}$, $\ce{-COOH}$, $\ce{-CHO}$: meta.`, r`Friedel–Crafts fails on rings with strong pulling groups and on aniline.`, r`Side chain with a benzylic H: hot $\ce{KMnO4}$ gives $\ce{-COOH}$.`]],
    [["products of ozonolysis given", "remove the two oxygen atoms and join the carbons."], ["1,3-butadiene with HBr", "cold: 1,2; warm: 1,4."], ["acidic hydrogen on an alkyne", r`white precipitate with ammoniacal $\ce{AgNO3}$.`]],
    ["The peroxide effect works only with HBr.", "Count cis and trans as two isomers when stereoisomers are asked."],
    [num("hyd-1", "main", r`How many open-chain isomers, including stereoisomers, does $\ce{C4H8}$ have?`, 4, r`1. But-1-ene, 2-methylpropene.
2. But-2-ene: cis and trans.
3. Four.`),
      num("hyd-2", "advanced", r`Ozonolysis ($\ce{O3}$, then $\ce{Zn/H2O}$) of an alkene gives only propanone and ethanal. Find its molar mass in g/mol.`, 70, r`1. Join the carbons: $\ce{(CH3)2C=CHCH3}$.
2. $\ce{C5H10}$: $70$ g/mol.`)]),
  note("che11-x11", "Boron and carbon families: diborane, boric acid, oxides and silicates.",
    [["Group 13", r`$\ce{B2H6}$: two B–H–B bridges (3 centres, 2 electrons), four ordinary B–H bonds, each B $sp^3$.`, r`$\ce{H3BO3}$ is a one-proton Lewis acid: it takes $\ce{OH-}$ from water. Borax contains $\ce{[B4O5(OH)4]^2-}$.`, r`$\ce{AlCl3}$ exists as $\ce{Al2Cl6}$. $+1$ becomes steadier down the group: $\ce{Tl+ > Tl^3+}$.`, r`Lewis acid order: $\ce{BF3 < BCl3 < BBr3}$ (back bonding).`],
      ["Group 14", r`$+2$ becomes steadier down: $\ce{Pb^2+}$ steady, $\ce{Sn^2+}$ reduces, $\ce{Pb^4+}$ oxidises.`, r`$\ce{CO2}$ is a gas of small molecules; $\ce{SiO2}$ is a giant network. $\ce{SiCl4}$ reacts with water; $\ce{CCl4}$ does not.`, r`Silicates share corners: ring $\ce{(SiO3)_n^{2n-}}$, sheet $\ce{(Si2O5)_n^{2n-}}$.`]],
    [["“inert pair”", "the lower state is steadier in the heaviest element."], ["white bead test", r`borax bead; $\ce{Co}$ gives blue.`]],
    ["Boric acid does not give its own proton.", "Graphite conducts along its layers only."],
    [multi("pbl-1", "main", r`Which statements about $\ce{B2H6}$ are true?`, ["It has two bridging hydrogen atoms", "It has 12 valence electrons", "All its B–H bonds have the same length", r`Each boron is $sp^3$`], "A,B,D", r`1. Two bridges and four end hydrogens: **A** is true.
2. Electrons: $2\times3+6=12$. **B** is true.
3. Bridge bonds are longer than end bonds. **C** is false.
4. Each B holds four H around it. **D** is true.`),
      num("pbl-2", "advanced", r`How many B–O–B links are in the borax anion $\ce{[B4O5(OH)4]^2-}$?`, 5, r`1. The four OH groups are end groups.
2. Each of the five other oxygen atoms joins two boron atoms.
3. Five links.`)]),
  note("che12-ch01", "Colligative properties with the van 't Hoff factor, and Raoult's law.",
    [["Colligative", r`$\Delta T_f=iK_fm$, $\Delta T_b=iK_bm$, $\pi=iCRT$, $\frac{p^0-p}{p^0}=\frac{in_2}{n_1+in_2}$.`, r`Breaking into $n$: $i=1+(n-1)\alpha$. Joining $n$ into one: $i=1-\left(1-\frac1n\right)\alpha$.`],
      ["Two liquids", r`$P=x_Ap_A^0+x_Bp_B^0$ and $y_A=\frac{x_Ap_A^0}P$. The vapour is richer in the more volatile liquid.`, r`Positive deviation: weaker A–B pull, $\Delta H_{mix}>0$, lowest-boiling azeotrope (ethanol–water). Negative: $\ce{HNO3}$–water, acetone–chloroform.`, r`Henry: $p=K_Hx$; larger $K_H$ means less soluble.`]],
    [["“experimental molar mass”", r`$i=\frac{M_{true}}{M_{seen}}$.`], ["order of freezing points", r`compare $i\times m$.`], ["ice separates on cooling", "the liquid left is at its own new freezing point."]],
    ["Molality uses the mass of solvent, not of solution.", "Acetic acid in benzene pairs up: i is about ½."],
    [num("slt-1", "main", r`Find the freezing point depression in K of $0.1$ molal $\ce{K2SO4}$ that is $80\%$ dissociated ($K_f=1.86$), to two decimal places.`, [0.48, 0.49], r`1. $i=1+2(0.8)=2.6$.
2. $\Delta T_f=2.6\times1.86\times0.1=0.48$ K.`),
      num("slt-2", "advanced", r`Pure A and B have vapour pressures $400$ and $200$ mm Hg. In an ideal solution $x_A=0.5$. Find the mole fraction of A in the vapour, to two decimal places.`, [0.66, 0.67], r`1. $P=200+100=300$ mm Hg.
2. $y_A=\frac{200}{300}=0.67$.`)]),
  note("che12-ch02", "Nernst equation, Faraday's laws and conductance.",
    [["Cells", r`$E^\circ=E^\circ_{cathode}-E^\circ_{anode}$; $E=E^\circ-\frac{0.059}n\log Q$ at $298$ K.`, r`$\Delta G^\circ=-nFE^\circ$, $\log K=\frac{nE^\circ}{0.059}$.`, r`New half-cell from two others: add $nE^\circ$, not $E^\circ$.`],
      ["Current and conductance", r`Moles of electrons $=\frac{It}{96500}$.`, r`$\Lambda_m=\frac{1000\kappa}M$; strong electrolyte: $\Lambda_m=\Lambda^\circ-A\sqrt C$; weak: $\alpha=\frac{\Lambda_m}{\Lambda^\circ}$.`, r`Kohlrausch: $\Lambda^\circ(\ce{CH3COOH})=\Lambda^\circ(\ce{CH3COONa})+\Lambda^\circ(\ce{HCl})-\Lambda^\circ(\ce{NaCl})$.`]],
    [["hydrogen electrode at some pH", r`$E=-0.059\,pH$ at 1 bar.`], ["products of electrolysis", "compare the ions with water; concentrated chloride gives chlorine."], ["cells in series", "same charge through each: equal equivalents."]],
    [r`$E^\circ$ does not change when the equation is multiplied; $\Delta G^\circ$ does.`, r`Solids and pure liquids are not in $Q$.`],
    [num("elc-1", "main", r`$2$ A flows for $965$ s through $\ce{CuSO4}$ solution. Find the mass of copper deposited in g (Cu $=63.5$), to two decimal places.`, [0.63, 0.64], r`1. Electrons: $\frac{2\times965}{96500}=0.02$ mol.
2. Copper: $0.01$ mol $=0.635$ g.`),
      num("elc-2", "advanced", r`Find the emf in V of $\ce{Zn|Zn^2+(0.1 M)||Cu^2+(0.001 M)|Cu}$ at $298$ K ($E^\circ=1.10$ V), to two decimal places.`, [1.04, 1.05], r`1. $Q=\frac{0.1}{0.001}=100$.
2. $E=1.10-\frac{0.059}2\times2=1.04$ V.`)]),
  note("che12-ch03", "First-order timing, Arrhenius with two temperatures, and order from data.",
    [["Rate laws", r`First order: $k=\frac{2.303}t\log\frac{a}{a-x}$, $t_{1/2}=\frac{0.693}k$. Zero order: $x=kt$, $t_{1/2}=\frac a{2k}$.`, r`First order steps: 50%, 75%, 87.5%, 93.75% after 1, 2, 3, 4 half-lives; 99.9% after about 10.`, r`$t_{1/2}\propto a^{1-n}$. Units of $k$: $(\text{mol/L})^{1-n}\,s^{-1}$.`],
      ["Temperature and mechanism", r`$k=Ae^{-E_a/RT}$; $\ln\frac{k_2}{k_1}=\frac{E_a}R\left(\frac1{T_1}-\frac1{T_2}\right)$.`, r`A catalyst lowers $E_a$ for both directions; $\Delta H$ and $K$ stay.`, r`The slow step fixes the rate. Replace an intermediate by using the fast equilibrium.`]],
    [["pressure given for a gas reaction", r`write the total pressure in terms of $p_0$ and $x$.`], [r`slope of $\ln k$ against $\frac1T$`, r`$-\frac{E_a}R$.`], ["side reactions", r`$k=k_1+k_2$; products in the ratio $k_1:k_2$.`]],
    ["Order comes from experiment, molecularity from a single step.", "Rate of change of a substance is its coefficient × the rate."],
    [num("kic-1", "main", r`A first-order reaction is $75\%$ complete in $60$ min. Find the time in min for $93.75\%$.`, 120, r`1. $75\%$ is two half-lives: $t_{1/2}=30$ min.
2. $93.75\%$ is four half-lives: $120$ min.`),
      num("kic-2", "advanced", r`The rate constant doubles from $300$ K to $310$ K. Find the activation energy in kJ/mol, to the nearest whole number ($\ln2=0.693$).`, [53, 54], r`1. $E_a=\frac{0.693\times8.314\times300\times310}{10}$.
2. $=53600$ J/mol, about $54$ kJ/mol.`)]),
  note("che12-ch04", "Colour, magnetic moment, permanganate and dichromate, and lanthanoid contraction.",
    [["d-block", r`$\mu=\sqrt{n(n+2)}$ BM. Colour needs a partly filled d level: $\ce{Sc^3+}$, $\ce{Ti^4+}$, $\ce{Cu+}$, $\ce{Zn^2+}$ have none.`, r`$\ce{MnO4-}$ and $\ce{CrO4^2-}$ are coloured by charge transfer though they are $d^0$.`, r`$E^\circ$ of $\ce{Cu^2+/Cu}$ is positive; $\ce{Mn^3+}$ and $\ce{Co^3+}$ are strong oxidants; $\ce{Cr^2+}$ is a strong reductant.`],
      ["Compounds and f-block", r`$\ce{2CrO4^2- + 2H+ <=> Cr2O7^2- + H2O}$: yellow to orange.`, r`$\ce{2KMnO4 ->[\Delta] K2MnO4 + MnO2 + O2}$.`, r`Lanthanoids: $+3$ is common; $\ce{Ce^4+}$ oxidises, $\ce{Eu^2+}$ reduces. The contraction makes $4d$ and $5d$ partners equal in size.`]],
    [["“number of coloured ions”", "write the d count for each."], ["chromyl chloride test", r`red vapour $\ce{CrO2Cl2}$: shows $\ce{Cl-}$.`]],
    ["Zn, Cd and Hg are not transition metals.", "Remove 4s electrons before 3d."],
    [num("dbl-1", "main", r`How many of these ions are coloured in water: $\ce{Sc^3+}$, $\ce{Ti^4+}$, $\ce{V^3+}$, $\ce{Cu+}$, $\ce{Cu^2+}$, $\ce{Ni^2+}$, $\ce{Zn^2+}$, $\ce{Fe^2+}$?`, 4, r`1. d electrons: 0, 0, 2, 10, 9, 8, 10, 6.
2. Coloured when the count is 1 to 9: $\ce{V^3+}$, $\ce{Cu^2+}$, $\ce{Ni^2+}$, $\ce{Fe^2+}$.
3. Four.`),
      num("dbl-2", "advanced", r`Find the sum of the oxidation numbers of chromium in $\ce{CrO5}$, $\ce{CrO2Cl2}$ and $\ce{[Cr(H2O)6]^3+}$.`, 15, r`1. $\ce{CrO5}$: one $\ce{=O}$ ($-2$) and four peroxide O ($-1$ each): $+6$.
2. $\ce{CrO2Cl2}$: $+6$. The aqua ion: $+3$.
3. Sum $15$.`)]),
  note("che12-ch06", "Which path: SN1, SN2, E1 or E2. Also reactions of aryl halides.",
    [["Choose the path", r`**SN2:** methyl > primary > secondary; strong nucleophile, polar aprotic solvent; the centre turns over.`, r`**SN1:** tertiary, benzyl, allyl; polar protic solvent; mixture of both forms; look for shifts.`, r`**E2:** strong base, heat; H and X on opposite sides; the more substituted alkene, but a bulky base gives the less substituted one.`, r`Leaving group: $\ce{I}$ > $\ce{Br}$ > $\ce{Cl}$ > $\ce{F}$.`],
      ["Useful reactions", r`$\ce{KCN}$ gives $\ce{R-CN}$, $\ce{AgCN}$ gives $\ce{R-NC}$; $\ce{KNO2}$ gives nitrite, $\ce{AgNO2}$ gives $\ce{R-NO2}$.`, r`Finkelstein: $\ce{NaI}$ in acetone. Swarts: $\ce{AgF}$. Wurtz: $\ce{Na}$ in dry ether.`, r`Aryl halide: replaced only under force, easier with $\ce{-NO2}$ at ortho or para.`]],
    [["rate with water or ethanol alone", "SN1: compare cations."], ["bridgehead or vinyl halide", "neither SN1 nor SN2."], [r`$\ce{Mg}$ in dry ether`, "Grignard reagent: any acidic H destroys it."]],
    ["Inversion refers to the arrangement in space, not to the sign of rotation.", "Alcoholic KOH removes HX; aqueous KOH replaces X."],
    [one("hal-1", "main", r`The correct order of SN2 rate with $\ce{I-}$ in acetone is`, [r`$\ce{CH3Br}$ > $\ce{CH3CH2Br}$ > $\ce{(CH3)2CHBr}$ > $\ce{(CH3)3CBr}$`, r`$\ce{(CH3)3CBr}$ > $\ce{(CH3)2CHBr}$ > $\ce{CH3CH2Br}$ > $\ce{CH3Br}$`, r`$\ce{CH3CH2Br}$ > $\ce{CH3Br}$ > $\ce{(CH3)2CHBr}$ > $\ce{(CH3)3CBr}$`, r`$\ce{CH3Br}$ > $\ce{(CH3)2CHBr}$ > $\ce{CH3CH2Br}$ > $\ce{(CH3)3CBr}$`], "A", r`1. In SN2 the nucleophile enters from the back.
2. More groups on the carbon block it.
3. So methyl is fastest and tertiary slowest.`),
      num("hal-2", "advanced", r`2-Bromo-2-methylbutane is heated with sodium ethoxide. How many hydrogen atoms in the **major** alkene are on carbons next to the double bond?`, 9, r`1. The major product is 2-methylbut-2-ene, $\ce{(CH3)2C=CHCH3}$.
2. Three $\ce{CH3}$ groups are next to the double bond: $9$ H.`)]),
  note("che12-ch07", "Tests, dehydration with shifts, ether cleavage and reactions of phenol.",
    [["Alcohols", r`Lucas reagent: tertiary at once, secondary in minutes, primary not at room temperature.`, r`PCC stops at the aldehyde; $\ce{KMnO4}$ or Jones goes to the acid.`, r`Dehydration goes through a cation (watch for shifts): $3^\circ>2^\circ>1^\circ$.`, r`Grignard: methanal gives primary, other aldehydes secondary, ketones tertiary alcohols.`],
      ["Phenols and ethers", r`Phenol: $\ce{Br2}$ water gives the 2,4,6-tribromo product; $\ce{CHCl3/NaOH}$ gives salicylaldehyde; $\ce{CO2/NaOH}$ gives salicylic acid.`, r`Cumene with $\ce{O2}$, then acid: phenol and propanone.`, r`Ether with $\ce{HI}$: I goes to the smaller group (SN2), or to a tertiary or benzyl group (SN1). Anisole gives phenol and $\ce{CH3I}$.`, r`Williamson: use the primary halide and the bulky alkoxide.`]],
    [["neutral FeCl₃ gives violet", "phenol group."], ["moles of CH₄ with CH₃MgI", "number of acidic hydrogens (Zerewitinoff)."]],
    ["The bond from oxygen to a benzene ring does not break with HI.", "o-Nitrophenol is steam volatile (hydrogen bond inside the molecule)."],
    [num("alc-1", "main", r`$1$ mol of glycerol reacts with excess $\ce{CH3MgI}$. Find the volume of methane in L at STP ($22.4$ L/mol).`, 67.2, r`1. Glycerol has three OH groups, each giving one $\ce{CH4}$.
2. $3\times22.4=67.2$ L.`),
      multi("alc-2", "advanced", "Which statements are true?", ["2-Methylpropan-2-ol gives turbidity at once with Lucas reagent", "Phenol gives 2,4,6-tribromophenol with bromine water", "Anisole gives iodobenzene and methanol with hot HI", "Phenol gives salicylaldehyde with chloroform and NaOH, then acid"], "A,B,D", r`1. Tertiary alcohols form the cation at once. **A** is true.
2. The OH group activates the ring strongly in water. **B** is true.
3. The ring–oxygen bond stays: phenol and $\ce{CH3I}$ form. **C** is false.
4. Reimer–Tiemann reaction. **D** is true.`)]),
  note("che12-ch08", "Aldol, Cannizzaro, tests and acid strength. Two questions in most papers.",
    [["Carbonyl", r`Addition rate: $\ce{HCHO}$ > $\ce{RCHO}$ > $\ce{R2CO}$.`, r`**Aldol** needs an $\alpha$-H. **Cannizzaro** (strong base) needs no $\alpha$-H: one molecule becomes alcohol, one acid.`, r`Tollens: aldehydes. Fehling: aliphatic aldehydes only. Iodoform: $\ce{CH3CO\bond{-}}$ or $\ce{CH3CH(OH)\bond{-}}$.`, r`To $\ce{CH2}$: $\ce{Zn(Hg)/HCl}$ (acid) or $\ce{N2H4/KOH}$ (base).`],
      ["Acids and derivatives", r`Acid strength rises with pulling groups near $\ce{-COOH}$: $\ce{FCH2COOH}$ > $\ce{ClCH2COOH}$ > $\ce{CH3COOH}$.`, r`Reactivity: acid chloride > anhydride > ester > amide.`, r`HVZ: $\ce{X2/P}$ puts X on the $\alpha$ carbon. $\ce{LiAlH4}$ reduces acids to alcohols; $\ce{NaBH4}$ does not.`, r`Heat removes $\ce{CO2}$ from $\beta$-keto acids. Rosenmund: $\ce{RCOCl}$ to $\ce{RCHO}$.`]],
    [["mixed aldol", "count self and cross products; no α-H on one partner gives one main product."], ["DIBAL-H", "ester or nitrile to aldehyde."], ["two carbonyls in one chain", "ring closure to five or six members."]],
    ["Benzaldehyde gives Tollens' test but not Fehling's.", "Formic acid gives Tollens' test."],
    [num("ald-1", "main", "How many of these give the iodoform test: ethanol, methanol, propanone, pentan-3-one, ethanal, propan-2-ol, benzaldehyde, acetophenone?", 5, r`1. Needed: $\ce{CH3CO\bond{-}}$ or $\ce{CH3CH(OH)\bond{-}}$.
2. Ethanol, propanone, ethanal, propan-2-ol and acetophenone have it.
3. Five.`),
      num("ald-2", "advanced", "A mixture of ethanal and propanal is treated with dilute NaOH in the cold. How many structurally different aldol products (β-hydroxy aldehydes) can form?", 4, r`1. Either aldehyde can give the enolate, and either can be attacked.
2. $2\times2=4$: two self and two cross products.`)]),
  note("che12-ch09", "Basic strength, tests for amines and the many uses of diazonium salts.",
    [["Basic strength", r`In water, ethyl: $2^\circ>3^\circ>1^\circ>\ce{NH3}$. Methyl: $2^\circ>1^\circ>3^\circ>\ce{NH3}$. In the gas phase: $3^\circ>2^\circ>1^\circ$.`, r`Aniline is weak (lone pair in the ring); pulling groups make it weaker.`],
      ["Making and testing", r`Gabriel: pure aliphatic primary amines only. Hoffmann bromamide: $\ce{RCONH2 -> RNH2}$ with one carbon less.`, r`Carbylamine test: primary amines only. Hinsberg: primary product dissolves in alkali, secondary does not, tertiary does not react.`],
      ["Diazonium", r`$\ce{ArN2+}$: $\ce{CuCl}$, $\ce{CuBr}$, $\ce{CuCN}$ (Sandmeyer); $\ce{KI}$; $\ce{HBF4}$ then heat (F); $\ce{H3PO2}$ (H); warm water (OH).`, r`Coupling with phenol or aniline at the para place gives orange or yellow dyes.`]],
    [["aniline with nitric and sulphuric acid", "much meta product, because the ring carries NH₃⁺. Protect as acetanilide."], ["“one carbon less”", "Hoffmann bromamide."]],
    ["Aniline does not undergo Friedel–Crafts reaction.", "Aliphatic diazonium salts break down at once."],
    [one("ami-1", "main", "The correct order of basic strength in water is", [r`$\ce{(C2H5)2NH}$ > $\ce{(C2H5)3N}$ > $\ce{C2H5NH2}$ > $\ce{NH3}$`, r`$\ce{(C2H5)3N}$ > $\ce{(C2H5)2NH}$ > $\ce{C2H5NH2}$ > $\ce{NH3}$`, r`$\ce{C2H5NH2}$ > $\ce{(C2H5)2NH}$ > $\ce{(C2H5)3N}$ > $\ce{NH3}$`, r`$\ce{(C2H5)2NH}$ > $\ce{C2H5NH2}$ > $\ce{(C2H5)3N}$ > $\ce{NH3}$`], "A", r`1. Ethyl groups push electrons, but the cation must also be held by water.
2. The balance gives $2^\circ>3^\circ>1^\circ$ for ethyl amines ($pK_b$ about 3.00, 3.25, 3.29).
3. Ammonia is last (4.75).`),
      num("ami-2", "advanced", "How many of these give the carbylamine test: aniline, N-methylaniline, ethanamine, benzylamine, triethylamine, acetamide?", 3, r`1. Only primary amines give it.
2. Aniline, ethanamine and benzylamine: three.`)]),
  note("che12-ch10", "Sugars, amino acids and nucleic acids: direct facts from NCERT, sometimes with counting.",
    [["Sugars", r`Reducing: all monosaccharides, maltose, lactose. Not reducing: sucrose, starch, cellulose.`, r`Glucose: $\ce{HI}$ gives n-hexane; $\ce{Br2}$ water gives gluconic acid; $\ce{HNO3}$ gives saccharic acid.`, r`Sucrose: $\alpha$-glucose C1 to $\beta$-fructose C2. Maltose: $\alpha$-1,4. Lactose and cellulose: $\beta$-1,4.`],
      ["Proteins and nucleic acids", r`Peptide bond: $\ce{-CO-NH\bond{-}}$; each bond loses one water. Isoelectric point: mean of the two $pK_a$ values for a neutral amino acid.`, r`Denaturing breaks the folding, not the chain.`, r`DNA: A=T (2 hydrogen bonds), G≡C (3). RNA has uracil and ribose.`, "Vitamins B and C dissolve in water; A, D, E, K in fat."]],
    [["number of peptides", "the order matters: n different amino acids used once give n!."], ["mass of a peptide", "sum of amino acids − 18 for each bond."]],
    ["Glycine has no chiral carbon.", "Fructose reduces Tollens' reagent though it is a ketone."],
    [num("bio-1", "main", "How many different tripeptides can be made from glycine, alanine and valine, using each once?", 6, r`1. The order from the free amino end matters.
2. $3!=6$.`),
      num("bio-2", "advanced", r`Find the molar mass of the tripeptide Gly–Ala–Gly (glycine $75$, alanine $89$ g/mol).`, 203, r`1. Sum: $75+89+75=239$.
2. Two peptide bonds: $-2\times18$.
3. $203$ g/mol.`)]),
  note("che12-x07", "Groups 15 to 18: structures of oxoacids and xenon compounds, and a few reactions.",
    [["Groups 15 and 16", r`$\ce{H3PO2}$: 1 OH, 2 P–H. $\ce{H3PO3}$: 2 OH, 1 P–H. $\ce{H3PO4}$: 3 OH. P–H makes it a reducing agent; OH gives the basicity.`, r`$\ce{H4P2O7}$: 4 OH and one P–O–P. $\ce{(HPO3)3}$: ring with three P–O–P.`, r`Peroxide link: $\ce{H2SO5}$, $\ce{H2S2O8}$. Base strength: $\ce{NH3}$ > $\ce{PH3}$ > $\ce{AsH3}$.`, r`Bond angle: $\ce{NH3 > PH3}$; $\ce{H2O > H2S}$.`],
      ["Groups 17 and 18", r`Acid strength: $\ce{HF < HCl < HBr < HI}$ and $\ce{HClO < HClO2 < HClO3 < HClO4}$.`, r`Bond energy: $\ce{Cl2}$ > $\ce{Br2}$ > $\ce{F2}$ > $\ce{I2}$.`, r`$\ce{XeF2}$ linear (3 lone pairs), $\ce{XeF4}$ flat square (2), $\ce{XeF6}$ bent octahedron (1), $\ce{XeO3}$ pyramid (1), $\ce{XeOF4}$ square pyramid (1).`]],
    [["basicity of a phosphorus acid", "count P–OH only."], [r`chlorine with cold or hot $\ce{NaOH}$`, r`cold gives $\ce{OCl-}$, hot gives $\ce{ClO3-}$.`], [r`brown ring`, r`$\ce{[Fe(H2O)5NO]^2+}$.`]],
    ["Hydrogen joined to phosphorus is not acidic.", r`$\ce{SO2}$ bleaches by reduction and the colour may return; $\ce{Cl2}$ bleaches by oxidation.`],
    [num("pbk-1", "main", r`Find the total number of P–OH groups in one molecule each of $\ce{H3PO2}$, $\ce{H3PO3}$ and $\ce{H4P2O7}$.`, 7, r`1. $\ce{H3PO2}$: 1. $\ce{H3PO3}$: 2. $\ce{H4P2O7}$: 4.
2. Total $7$.`),
      num("pbk-2", "advanced", r`Find the total number of lone pairs on xenon in $\ce{XeF2}$, $\ce{XeF4}$, $\ce{XeF6}$ and $\ce{XeOF4}$ taken together.`, 7, r`1. Xe has 8 outer electrons. Lone pairs $=\frac{8-\text{electrons used in bonds}}2$.
2. $3,\ 2,\ 1$ and for $\ce{XeOF4}$: $\frac{8-4-2}2=1$.
3. Total $7$.`)]),
  note("che12-x17", "Salt analysis, titrations and functional-group tests. Now a regular part of Main.",
    [["Salt analysis", r`Groups: I $\ce{Pb^2+}$ (dilute $\ce{HCl}$); II $\ce{Cu^2+}$, $\ce{As^3+}$ ($\ce{H2S}$ in acid); III $\ce{Fe^3+}$, $\ce{Al^3+}$ ($\ce{NH4OH}$); IV $\ce{Zn^2+}$, $\ce{Mn^2+}$, $\ce{Ni^2+}$, $\ce{Co^2+}$; V $\ce{Ba^2+}$, $\ce{Sr^2+}$, $\ce{Ca^2+}$.`, r`$\ce{Fe^3+}$ with $\ce{K4[Fe(CN)6]}$: blue; with $\ce{SCN-}$: blood red. $\ce{Ni^2+}$ with DMG: rosy red. $\ce{NH4+}$ with Nessler: brown.`, r`$\ce{NO3-}$: brown ring. $\ce{PO4^3-}$: yellow with ammonium molybdate. $\ce{CO3^2-}$: brisk gas with dilute acid.`],
      ["Titration", r`$n_1M_1V_1=n_2M_2V_2$. Strong acid and strong base: either indicator. Weak acid: phenolphthalein. Weak base: methyl orange.`, r`$\ce{KMnO4}$ is its own indicator; use dilute $\ce{H2SO4}$, not $\ce{HCl}$ or $\ce{HNO3}$.`, r`Oxalic acid needs about $60^\circ$C with $\ce{KMnO4}$.`]],
    [["“which reagent separates”", r`compare solubility in excess $\ce{NaOH}$ or $\ce{NH3}$.`], ["flame colours", "Ca brick red, Sr crimson, Ba apple green, Cu blue-green, Na golden."]],
    [r`$\ce{NH4Cl}$ is added in group III to keep $\ce{OH-}$ low.`, "Rinse the burette with the solution, the flask with water only."],
    [num("prc-1", "main", r`What volume in mL of $0.1$ M $\ce{NaOH}$ neutralises $20$ mL of $0.05$ M oxalic acid?`, 20, r`1. Oxalic acid gives two protons.
2. $2\times0.05\times20=0.1V$, so $V=20$ mL.`),
      multi("prc-2", "advanced", "Which pairs of ion, reagent and result are correct?", [r`$\ce{Fe^3+}$ + $\ce{K4[Fe(CN)6]}$: blue`, r`$\ce{NH4+}$ + Nessler's reagent: brown`, r`$\ce{Ni^2+}$ + dimethylglyoxime in ammonia: rosy red`, r`$\ce{Pb^2+}$ + $\ce{KI}$: red`], "A,B,C", r`1. Prussian blue forms. **A** is correct.
2. The brown iodide of Millon's base forms. **B** is correct.
3. $\ce{[Ni(dmg)2]}$ is rosy red. **C** is correct.
4. $\ce{PbI2}$ is yellow. **D** is wrong.`)]),
];
