import { multi, one, r, type Practice } from "./types";

/**
 * Advanced set: the question types that fill most of a JEE Advanced paper (one or more correct, matching lists).
 * Original questions. Each is added to the practice of its chapter; each key is recomputed in checks.advanced.ts.
 */
export const ADVANCED_SET: Record<string, Practice[]> = {
  "mat12-ch03": [
    multi("adv-mat", "advanced", r`Let $A=\begin{pmatrix}1&1&0\\0&1&1\\0&0&1\end{pmatrix}$. Which statements are true?`,
      [r`The sum of all entries of $A^{10}$ is $68$.`, r`$A^3-3A^2+3A=I$`, r`$\operatorname{adj}A=A^2-3A+3I$`, r`$\det(A^2+A)=4$`], "A,B,C", r`1. Write $A=I+N$ with $N^3=0$. So $A^{10}=I+10N+45N^2$.
2. $N$ has two entries 1 and $N^2$ has one. Sum $=3+20+45=68$. **A is true.**
3. $(A-I)^3=N^3=0$ gives $A^3-3A^2+3A=I$. **B is true.**
4. Then $A^{-1}=A^2-3A+3I$, and $\det A=1$, so $\operatorname{adj}A=A^{-1}$. **C is true.**
5. $\det(A^2+A)=\det A\cdot\det(A+I)=1\cdot2^3=8$. **D is false.**`)],
  "mat12-ch13": [
    multi("adv-prb", "advanced", r`A bag has 3 red and 2 blue balls. A fair die is thrown. If it shows 1 or 2, two balls are drawn one by one **with** replacement; otherwise two are drawn **without** replacement. Let $E$ be “both balls are red”. Which statements are true?`,
      [r`$P(E)=\dfrac8{25}$`, r`Given $E$, the probability that the draw was with replacement is $\dfrac13$.`, r`The expected number of red balls is $\dfrac65$.`, r`The probability that the two balls have different colours is $\dfrac{12}{25}$.`], "A,C", r`1. With replacement: $P(E)=\frac9{25}$. Without: $\frac35\cdot\frac24=\frac3{10}$.
2. $P(E)=\frac13\cdot\frac9{25}+\frac23\cdot\frac3{10}=\frac3{25}+\frac15=\frac8{25}$. **A is true.**
3. Bayes: $\frac{3/25}{8/25}=\frac38$, not $\frac13$. **B is false.**
4. Each draw is red with probability $\frac35$ in both cases, so the expected number is $\frac65$. **C is true.**
5. Different colours: $\frac13\cdot\frac{12}{25}+\frac23\cdot\frac35=\frac{14}{25}$. **D is false.**`)],
  "mat12-ch06": [
    multi("adv-aod", "advanced", r`Let $f(x)=(x^2-3)e^x$ for real $x$. Which statements are true?`,
      [r`$f$ has exactly one point of inflection.`, r`$f$ is increasing on $(-\infty,-3)$.`, r`$f(x)=-1$ has exactly one real solution.`, r`$f(x)=k$ has three distinct real solutions exactly when $0<k<6e^{-3}$.`], "B,D", r`1. $f'(x)=(x^2+2x-3)e^x=(x+3)(x-1)e^x$. Positive for $x<-3$. **B is true.**
2. Local maximum $f(-3)=6e^{-3}$, local minimum $f(1)=-2e$. Also $f\to0^+$ as $x\to-\infty$ and $f\to\infty$ as $x\to\infty$.
3. A line $y=k$ cuts all three branches only for $0<k<6e^{-3}$. **D is true.**
4. $-2e<-1<0$, so $y=-1$ cuts the falling and the last rising branch: two solutions. **C is false.**
5. $f''(x)=(x^2+4x-1)e^x$ changes sign at $x=-2\pm\sqrt5$: two points. **A is false.**`)],
  "mat12-ch09": [
    multi("adv-deq", "advanced", r`Let $y(x)$ satisfy $\dfrac{dy}{dx}+y\tan x=\sec x$ on $\left(-\dfrac\pi2,\dfrac\pi2\right)$ with $y(0)=1$. Which statements are true?`,
      [r`$y$ is zero at exactly two points of the interval.`, r`The greatest value of $y$ is $\sqrt2$.`, r`$y$ is increasing on the whole interval.`, r`$\displaystyle\int_0^{\pi/2}y\,dx=2$`], "B,D", r`1. The integrating factor is $\sec x$: $(y\sec x)'=\sec^2x$, so $y\sec x=\tan x+C$.
2. $y(0)=1$ gives $C=1$ and $y=\sin x+\cos x=\sqrt2\sin\left(x+\frac\pi4\right)$.
3. Maximum $\sqrt2$ at $x=\frac\pi4$, after which $y$ falls. **B is true, C is false.**
4. Zero only at $x=-\frac\pi4$. **A is false.**
5. $\int_0^{\pi/2}(\sin x+\cos x)dx=2$. **D is true.**`)],
  "mat11-ch10": [
    one("adv-con", "advanced", r`Match each conic with its eccentricity.

**(P)** Ellipse whose latus rectum is half of its minor axis
**(Q)** Hyperbola whose asymptotes are perpendicular
**(R)** Ellipse whose foci subtend a right angle at an end of the minor axis
**(S)** Hyperbola $\frac{x^2}{a^2}-\frac{y^2}{b^2}=1$ whose asymptotes make $30^\circ$ with the $x$-axis

(1) $\frac2{\sqrt3}$   (2) $\frac{\sqrt3}2$   (3) $\frac1{\sqrt2}$   (4) $\sqrt2$   (5) $2$`,
      ["P→3, Q→4, R→2, S→5", "P→2, Q→4, R→3, S→1", "P→2, Q→5, R→3, S→4", "P→3, Q→1, R→2, S→4"], "B", r`1. P: $\frac{2b^2}a=b$ gives $a=2b$, so $e=\sqrt{1-\frac14}=\frac{\sqrt3}2$ → (2).
2. Q: perpendicular asymptotes mean $a=b$, so $e=\sqrt2$ → (4).
3. R: the right angle at the end of the minor axis gives $b=c$, so $a=\sqrt2c$ and $e=\frac1{\sqrt2}$ → (3).
4. S: $\frac ba=\tan30^\circ=\frac1{\sqrt3}$, so $e=\sqrt{1+\frac13}=\frac2{\sqrt3}$ → (1).`)],
  "mat11-ch04": [
    multi("adv-cpx", "advanced", r`Let $z$ be a complex number with $|z|=1$. Which statements are true?`,
      [r`For $z\ne1$, $\dfrac{1+z}{1-z}$ is zero or purely imaginary.`, r`The least value of $|z-3-4i|$ is $5$.`, r`The greatest value of $|z^2+z+1|$ is $3$.`, r`Exactly seven such $z$ satisfy $z^6=\bar z$.`], "A,C,D", r`1. Put $z=e^{i\theta}$: $\frac{1+z}{1-z}=i\cot\frac\theta2$. **A is true.**
2. The centre is at distance 5 from $3+4i$, so the least distance is $5-1=4$. **B is false.**
3. $|z^2+z+1|=|z+\bar z+1|=|2\cos\theta+1|\le3$, reached at $z=1$. **C is true.**
4. On the unit circle $\bar z=\frac1z$, so $z^7=1$: seven roots. **D is true.**`)],
  "mat12-ch10": [
    multi("adv-vec", "advanced", r`Let $\vec a=\hat i+\hat j+\hat k$ and $\vec b=\hat j-\hat k$. The vector $\vec c$ satisfies $\vec a\times\vec c=\vec b$ and $\vec a\cdot\vec c=3$. Which statements are true?`,
      [r`The angle between $\vec a$ and $\vec c$ is $60^\circ$.`, r`$|\vec c|=\sqrt{\dfrac{11}3}$`, r`The parallelepiped with edges $\vec a,\vec b,\vec c$ has volume $2$.`, r`$\vec b$ is perpendicular to $\vec c$.`], "B,C,D", r`1. $|\vec a\times\vec c|^2+(\vec a\cdot\vec c)^2=|\vec a|^2|\vec c|^2$: $2+9=3|\vec c|^2$, so $|\vec c|^2=\frac{11}3$. **B is true.**
2. $\cos\theta=\frac3{\sqrt3\sqrt{11/3}}=\frac3{\sqrt{11}}\ne\frac12$. **A is false.**
3. Volume $=|\vec b\cdot(\vec a\times\vec c)|=|\vec b|^2=2$. **C is true.**
4. $\vec b=\vec a\times\vec c$ is perpendicular to $\vec c$. **D is true.**`)],
  "mat12-ch11": [
    one("adv-tdg", "advanced", r`$P'$ is the image of $P(1,2,3)$ in the line $x=y=z$, and $O$ is the origin. The area of triangle $OPP'$ is`,
      [r`$\sqrt6$`, r`$3\sqrt2$`, r`$2\sqrt6$`, r`$4\sqrt6$`], "C", r`1. The foot of the perpendicular is $(t,t,t)$ with $(t-1)+(t-2)+(t-3)=0$, so $t=2$: $F=(2,2,2)$.
2. $PF=\sqrt{1+0+1}=\sqrt2$, so $PP'=2\sqrt2$.
3. $OF=2\sqrt3$ is perpendicular to $PP'$.
4. Area $=\frac12\cdot2\sqrt2\cdot2\sqrt3=2\sqrt6$.`)],
  "phy11-ch06": [
    multi("adv-rot", "advanced", r`A uniform rod of mass $M$ and length $L$ is at rest on a smooth horizontal table. A sudden impulse $J$, perpendicular to the rod, acts at one end. Which statements are true?`,
      [r`The centre of mass moves with speed $\dfrac JM$.`, r`While the rod turns through $180^\circ$, its centre moves $\dfrac{\pi L}3$.`, r`The kinetic energy of the rod is $\dfrac{2J^2}M$.`, r`Just after the impulse, the point of the rod at rest is $\dfrac L6$ from the centre.`], "A,C,D", r`1. $J=Mv$ gives $v=\frac JM$. **A is true.**
2. About the centre: $J\frac L2=\frac{ML^2}{12}\omega$, so $\omega=\frac{6J}{ML}$.
3. $K=\frac12Mv^2+\frac12I\omega^2=\frac{J^2}{2M}+\frac{3J^2}{2M}=\frac{2J^2}M$. **C is true.**
4. The point at rest is at $\frac v\omega=\frac L6$ from the centre, on the side away from the hit. **D is true.**
5. Time for $\pi$ rad: $\frac\pi\omega=\frac{\pi ML}{6J}$; distance $=\frac{\pi L}6$. **B is false.**`)],
  "phy11-ch11": [
    multi("adv-thr", "advanced", r`One mole of a monatomic ideal gas goes round the cycle: $A\to B$ at constant pressure $P_0$ from volume $V_0$ to $2V_0$; $B\to C$ at constant volume until the temperature is that of $A$; $C\to A$ at constant temperature. Which statements are true?`,
      [r`The efficiency of the cycle is $\dfrac{2(1-\ln2)}5$.`, r`The net work done by the gas is $P_0V_0\ln2$.`, r`The gas gives out heat $\dfrac32P_0V_0$ in $B\to C$.`, r`The entropy of the gas increases in $C\to A$.`], "A,C", r`1. $T_B=2T_A$ and $RT_A=P_0V_0$.
2. Work: $P_0V_0$ in $A\to B$, $0$ in $B\to C$, $-P_0V_0\ln2$ in $C\to A$. Net $=P_0V_0(1-\ln2)$. **B is false.**
3. Heat is taken in only in $A\to B$: $\frac52R(2T_A-T_A)=\frac52P_0V_0$.
4. Efficiency $=\frac{1-\ln2}{5/2}=\frac{2(1-\ln2)}5$. **A is true.**
5. $B\to C$: $\frac32R(T_A-2T_A)=-\frac32P_0V_0$. **C is true.**
6. $C\to A$ is an isothermal compression, so the entropy falls by $R\ln2$. **D is false.**`)],
  "phy11-ch12": [
    one("adv-mhc", "advanced", r`One mole of a monatomic ideal gas is taken through the processes in List I. Match each with its molar heat capacity.

**(P)** $PV^2=$ constant
**(Q)** $P\propto V$
**(R)** $V\propto T^2$
**(S)** $PV^3=$ constant

(1) $R$   (2) $2R$   (3) $\frac R2$   (4) $\frac{7R}2$   (5) $\frac{5R}2$`,
      ["P→3, Q→2, R→5, S→1", "P→1, Q→4, R→2, S→3", "P→1, Q→2, R→4, S→3", "P→3, Q→2, R→4, S→1"], "D", r`1. For $PV^n=$ constant, $C=\frac32R+\frac R{1-n}$.
2. P: $n=2$, $C=\frac32R-R=\frac R2$ → (3).
3. Q: $n=-1$, $C=\frac32R+\frac R2=2R$ → (2).
4. R: $T\propto V^{1/2}$ and $PV\propto T$ give $PV^{1/2}=$ constant. $n=\frac12$, $C=\frac32R+2R=\frac72R$ → (4).
5. S: $n=3$, $C=\frac32R-\frac R2=R$ → (1).`)],
  "phy12-ch02": [
    multi("adv-pot", "advanced", r`Two thin concentric conducting shells have radii $R$ and $2R$. The inner one has charge $Q$ and the outer one $-2Q$. Let $k=\frac1{4\pi\epsilon_0}$ and let the potential be zero at infinity. Which statements are true?`,
      [r`The potential of the inner shell is zero.`, r`The field at distance $\dfrac{3R}2$ from the centre is $\dfrac{4kQ}{9R^2}$.`, r`The outer surface of the outer shell has charge $-2Q$.`, r`If a thin wire joins the shells, the heat produced is $\dfrac{kQ^2}{4R}$.`], "A,B,D", r`1. $V_{in}=\frac{kQ}R-\frac{2kQ}{2R}=0$. **A is true.**
2. Between the shells only $Q$ counts: $E=\frac{kQ}{(3R/2)^2}=\frac{4kQ}{9R^2}$. **B is true.**
3. The inner surface of the outer shell has $-Q$, so its outer surface has $-2Q+Q=-Q$. **C is false.**
4. After joining, all charge is on the outside, and the field outside does not change. The energy between the shells is lost: $\frac{kQ^2}2\left(\frac1R-\frac1{2R}\right)=\frac{kQ^2}{4R}$. **D is true.**`)],
  "phy12-ch06": [
    multi("adv-emi", "advanced", r`A rod of mass $0.1$ kg slides without friction on two long parallel rails $0.5$ m apart. A field of $2$ T is perpendicular to their plane and a $2\ \Omega$ resistor joins the rails; all other resistance is negligible. The rod is given a speed of $4$ m/s and left alone. Which statements are true?`,
      [r`The rod stops after moving $0.8$ m in all.`, r`The total charge through the resistor is $0.8$ C.`, r`The rod has lost half of its kinetic energy after $0.1\ln2$ s.`, r`The deceleration at the start is $10$ m/s².`], "A,C", r`1. $B\ell=1$ T m. Force $=\frac{B^2\ell^2v}R=\frac v2$, so $a=\frac{v}{0.2}$. At the start $a=20$ m/s². **D is false.**
2. $v=4e^{-t/0.2}$. Distance $=4\times0.2=0.8$ m. **A is true.**
3. Charge: $B\ell q=mv_0$, so $q=0.4$ C. **B is false.**
4. $K\propto v^2\propto e^{-t/0.1}$, which is half at $t=0.1\ln2$ s. **C is true.**`)],
  "phy12-ch09": [
    multi("adv-prm", "advanced", r`A prism has angle $60^\circ$ and refractive index $\sqrt3$, and stands in air. Light meets its first face at angle of incidence $i$ in the principal plane, from the side of the base. Which statements are true? ($\sin^{-1}\frac1{\sqrt3}\approx35.3^\circ$)`,
      [r`The least deviation is $60^\circ$.`, r`For $i=40^\circ$ the light is totally reflected at the second face.`, r`At least deviation, the angle of refraction at the first face is $45^\circ$.`, r`When $i$ is almost $90^\circ$, the light leaves the second face at less than $50^\circ$ to the normal.`], "A,B,D", r`1. At least deviation $r_1=r_2=30^\circ$ and $\sin i=\sqrt3\sin30^\circ$, so $i=60^\circ$ and $\delta=60^\circ$. **A is true, C is false.**
2. The light gets out only if $r_2\le35.3^\circ$, so $r_1\ge24.7^\circ$ and $\sin i\ge\sqrt3\sin24.7^\circ\approx0.725$, so $i\ge46.5^\circ$. At $40^\circ$ it is totally reflected. **B is true.**
3. By reversing the path, light entering at nearly $90^\circ$ leaves at about $46.5^\circ$. **D is true.**`)],
  "phy12-ch12": [
    multi("adv-atm", "advanced", r`Compare the hydrogen atom with the $\ce{He+}$ ion (Bohr model, equal nuclear-mass correction ignored). Which statements are true?`,
      [r`Removing the electron from the $n=2$ level of $\ce{He+}$ needs $3.4$ eV.`, r`A photon from the $n=4\to2$ change of $\ce{He+}$ can take a hydrogen atom from $n=1$ to $n=2$.`, r`The $n=2$ orbit of $\ce{He+}$ has twice the radius of the $n=1$ orbit of hydrogen.`, r`The electron has the same speed in the $n=2$ orbit of $\ce{He+}$ and the $n=1$ orbit of hydrogen.`], "B,C,D", r`1. $E_n=-13.6\frac{Z^2}{n^2}$ eV. For $\ce{He+}$, $n=2$: $-13.6$ eV, so $13.6$ eV is needed. **A is false.**
2. $4\to2$ in $\ce{He+}$: $13.6\times4\left(\frac14-\frac1{16}\right)=10.2$ eV, the same as $1\to2$ in hydrogen. **B is true.**
3. $r\propto\frac{n^2}Z=\frac42=2$. **C is true.**
4. $v\propto\frac Zn=\frac22=1$. **D is true.**`)],
  "phy12-ch10": [
    multi("adv-ydse", "advanced", r`In a double-slit experiment the slits are $0.3$ mm apart, the screen is $1$ m away and $\lambda=600$ nm. A thin film of thickness $2.4\ \mu$m and refractive index $1.5$ covers the upper slit. $O$ is the point of the screen opposite the middle of the slits. Both slits still give equal intensity. Which statements are true?`,
      [r`The fringe width is $2$ mm.`, r`The central bright fringe moves $4$ mm up.`, r`$O$ becomes a dark point.`, r`At $0.5$ mm from $O$ the intensity is half of the greatest intensity.`], "A,B,D", r`1. $\beta=\frac{\lambda D}d=\frac{600\times10^{-9}}{0.3\times10^{-3}}=2$ mm. **A is true.**
2. Shift $=\frac{(\mu-1)tD}d=\frac{1.2\times10^{-6}}{0.3\times10^{-3}}=4$ mm, towards the covered slit. **B is true.**
3. $4$ mm is exactly two fringes, so $O$ is still bright. **C is false.**
4. $0.5$ mm is a quarter of a fringe: $\phi=\frac\pi2$ and $I=I_0\cos^2\frac\pi4=\frac{I_0}2$. **D is true.**`)],
  "che11-ch04": [
    multi("adv-mot", "advanced", r`Use molecular orbital theory. Which statements are true?`,
      [r`The bond in $\ce{O2+}$ is stronger than in $\ce{O2}$.`, r`$\ce{B2}$ is paramagnetic and $\ce{C2}$ is diamagnetic.`, r`The bond in $\ce{N2+}$ is stronger than in $\ce{N2}$.`, r`$\ce{NO+}$ and $\ce{CO}$ have the same bond order.`], "A,B,D", r`1. $\ce{O2}$ loses a $\pi^*$ electron: bond order $2\to2.5$. **A is true.**
2. Up to $\ce{N2}$ the $\pi_{2p}$ level is below $\sigma_{2p}$. $\ce{B2}$ has $\pi^1\pi^1$ (two unpaired), $\ce{C2}$ has $\pi^2\pi^2$ (none). **B is true.**
3. $\ce{N2}$ loses a bonding electron: $3\to2.5$. **C is false.**
4. Both have 10 valence electrons and bond order 3. **D is true.**`)],
  "che12-ch03": [
    multi("adv-kin", "advanced", r`$\ce{A}$ changes at the same time into $\ce{B}$ ($k_1=0.02\ \text{min}^{-1}$) and into $\ce{C}$ ($k_2=0.03\ \text{min}^{-1}$), both first order. At the start only $\ce{A}$ is present. Which statements are true?`,
      [r`The half-life of $\ce{A}$ is about $13.9$ min.`, r`The ratio $\frac{[\ce{B}]}{[\ce{C}]}$ grows with time.`, r`When all $\ce{A}$ is used up, $40\%$ of it has become $\ce{B}$.`, r`If the activation energy is higher for $\ce{B}$ than for $\ce{C}$, heating raises the share of $\ce{B}$.`], "A,C,D", r`1. $\ce{A}$ falls with $k=k_1+k_2=0.05$: $t_{1/2}=\frac{0.693}{0.05}=13.9$ min. **A is true.**
2. $\frac{[\ce{B}]}{[\ce{C}]}=\frac{k_1}{k_2}=\frac23$ at every moment. **B is false.**
3. Share of $\ce{B}$ $=\frac{k_1}{k_1+k_2}=40\%$. **C is true.**
4. $\frac{k_1}{k_2}\propto e^{-(E_1-E_2)/RT}$ grows with $T$ when $E_1>E_2$. **D is true.**`)],
  "che12-ch02": [
    one("adv-ele", "advanced", r`The cell $\ce{Pt}\,|\,\ce{H2}(1\ \text{bar})\,|\,\ce{HA}(0.1\ \text{M})$ $||\,\ce{Cu^2+}(0.01\ \text{M})\,|\,\ce{Cu}$ works at $298$ K. $K_a(\ce{HA})=10^{-5}$, $E^\circ(\ce{Cu^2+}/\ce{Cu})=0.34$ V and $\frac{2.303RT}F=0.059$ V. Its emf is closest to`,
      ["0.340 V", "0.399 V", "0.458 V", "0.517 V"], "C", r`1. $[\ce{H+}]=\sqrt{K_ac}=\sqrt{10^{-5}\times0.1}=10^{-3}$ M, so pH $=3$.
2. Hydrogen electrode: $E=-0.059\times3=-0.177$ V.
3. Copper electrode: $E=0.34+\frac{0.059}2\log10^{-2}=0.281$ V.
4. Emf $=0.281-(-0.177)=0.458$ V.`)],
  "che11-ch06": [
    multi("adv-ion", "advanced", r`$100$ mL of $0.1$ M $\ce{CH3COOH}$ ($K_a=1.8\times10^{-5}$) is titrated with $0.1$ M $\ce{NaOH}$ at $298$ K. Which statements are true?`,
      [r`After $50$ mL of base the pH is about $4.74$.`, r`After $100$ mL of base the pH is $7$.`, r`After $25$ mL of base $\frac{[\ce{CH3COO-}]}{[\ce{CH3COOH}]}$ is about $\frac13$.`, r`After $150$ mL of base the pH is about $12.3$.`], "A,C,D", r`1. At half-way, acid and salt are equal: pH $=$ p$K_a=4.74$. **A is true.**
2. At $100$ mL only $0.05$ M $\ce{CH3COONa}$ is left, a basic salt: pH $=7+\frac12(4.74+\log0.05)\approx8.7$. **B is false.**
3. $2.5$ mmol salt and $7.5$ mmol acid: ratio $\frac13$. **C is true.**
4. Extra $\ce{OH-}$: $\frac{5\ \text{mmol}}{250\ \text{mL}}=0.02$ M, pOH $=1.7$, pH $=12.3$. **D is true.**`)],
  "che11-ch02": [
    multi("adv-orb", "advanced", r`Which statements about orbitals are true?`,
      [r`The $3s$ and $3p$ orbitals have the same total number of nodes.`, r`The $4d$ orbital has two radial nodes.`, r`The shell $n=4$ has $16$ orbitals.`, r`In $\ce{He+}$ the $2s$ and $2p$ orbitals have the same energy.`], "A,C,D", r`1. Total nodes $=n-1=2$ for both ($3s$: 2 radial; $3p$: 1 radial, 1 angular). **A is true.**
2. Radial nodes $=n-\ell-1=4-2-1=1$. **B is false.**
3. Number of orbitals $=n^2=16$. **C is true.**
4. With one electron the energy depends on $n$ only. **D is true.**`)],
  "che12-ch05": [
    one("adv-mag", "advanced", r`Match each complex with its spin-only magnetic moment in BM. ($\ce{CN-}$ is a strong-field and $\ce{F-}$ a weak-field ligand.)

**(P)** $\ce{[Fe(CN)6]^4-}$
**(Q)** $\ce{[FeF6]^3-}$
**(R)** $\ce{[Cr(NH3)6]^3+}$
**(S)** $\ce{[Fe(CN)6]^3-}$

(1) $1.73$   (2) $0$   (3) $3.87$   (4) $5.92$   (5) $4.90$`,
      ["P→2, Q→4, R→3, S→1", "P→5, Q→4, R→3, S→1", "P→2, Q→1, R→3, S→4", "P→2, Q→5, R→1, S→3"], "A", r`1. P: $\ce{Fe^2+}$, $d^6$ strong field, $t_{2g}^6$: no unpaired electron, $0$ → (2).
2. Q: $\ce{Fe^3+}$, $d^5$ weak field: 5 unpaired, $\sqrt{35}=5.92$ → (4).
3. R: $\ce{Cr^3+}$, $d^3$: 3 unpaired, $\sqrt{15}=3.87$ → (3).
4. S: $\ce{Fe^3+}$, $d^5$ strong field, $t_{2g}^5$: 1 unpaired, $\sqrt3=1.73$ → (1).`)],
  "che12-ch01": [
    multi("adv-sol", "advanced", r`Liquids $\ce{A}$ and $\ce{B}$ form an ideal solution. Pure $\ce{A}$ has vapour pressure $300$ torr and pure $\ce{B}$ $100$ torr. A mixture of equal moles is kept at constant temperature in a cylinder with a piston. Which statements are true?`,
      [r`The first vapour formed has mole fraction $0.75$ of $\ce{A}$.`, r`If that first vapour is fully condensed, the vapour over the new liquid has mole fraction $0.9$ of $\ce{A}$.`, r`The total pressure is a linear function of the mole fraction of $\ce{A}$ in the vapour.`, r`The last drop of liquid disappears at a pressure of $150$ torr.`], "A,B,D", r`1. $P=150+50=200$ torr, $y_A=\frac{150}{200}=0.75$. **A is true.**
2. New liquid: $x_A=0.75$. $y_A=\frac{225}{225+25}=0.9$. **B is true.**
3. $\frac1P=\frac{y_A}{300}+\frac{y_B}{100}$, so $P$ is not linear in $y_A$. **C is false.**
4. At the last drop the vapour has $y_A=0.5$: $\frac1P=\frac{0.5}{300}+\frac{0.5}{100}=\frac1{150}$. **D is true.**`)],
  "che11-ch05": [
    multi("adv-gib", "advanced", r`For $\ce{CaCO3(s) <=> CaO(s) + CO2(g)}$, $\Delta H^\circ=178$ kJ/mol and $\Delta S^\circ=160.5$ J/(K mol), both taken as constant. Which statements are true?`,
      [r`Adding more $\ce{CaCO3}$ at equilibrium raises the pressure of $\ce{CO2}$.`, r`At $298$ K the forward change is not spontaneous under standard conditions.`, r`The equilibrium pressure of $\ce{CO2}$ is $1$ bar at about $1109$ K.`, r`At $1200$ K the equilibrium pressure of $\ce{CO2}$ is about $4.3$ bar.`], "B,C,D", r`1. $K_p=P_{\ce{CO2}}$ depends on temperature only; a solid does not change it. **A is false.**
2. $\Delta G^\circ(298)=178-298\times0.1605=130$ kJ/mol $>0$. **B is true.**
3. $\Delta G^\circ=0$ at $T=\frac{178000}{160.5}=1109$ K, where $K_p=1$. **C is true.**
4. $\Delta G^\circ(1200)=178000-192600=-14600$ J. $\ln K_p=\frac{14600}{8.314\times1200}=1.463$, $K_p=4.3$. **D is true.**`)],
};
