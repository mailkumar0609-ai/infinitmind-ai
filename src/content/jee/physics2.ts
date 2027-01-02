import { note, num, r, type JeeNote } from "./types";

export const PHYSICS2: JeeNote[] = [
  note("phy11-ch01", "Dimensions of strange combinations, percentage errors, and vernier or screw gauge readings. Almost certain in Main.",
    [["Dimensions", r`$[h]=ML^2T^{-1}$, $[G]=M^{-1}L^3T^{-2}$, $[\epsilon_0]=M^{-1}L^{-3}T^4A^2$, $[\mu_0]=MLT^{-2}A^{-2}$.`, r`Use pairs: $\frac1{\sqrt{\mu_0\epsilon_0}}=c$, $RC$ and $\frac LR$ are times, $\epsilon_0E^2$ and $\frac{B^2}{\mu_0}$ are energy per volume.`],
      ["Errors", r`$z=\frac{a^pb^q}{c^s}$: $\frac{\Delta z}z=p\frac{\Delta a}a+q\frac{\Delta b}b+s\frac{\Delta c}c$. All parts add.`, r`Sum or difference: absolute errors add.`],
      ["Instruments", r`Vernier: least count $=1\,MSD-1\,VSD$. Screw gauge: pitch ÷ divisions.`, "Correct reading = reading − zero error (with its sign)."]],
    [["n VSD equal m MSD", r`$1\,VSD=\frac mn\,MSD$.`], ["a quantity from a pendulum or wire", "the squared measurement matters most."], ["exponential or log in a formula", "its inside has no dimensions."]],
    ["A positive zero error is subtracted.", "Percentage errors add even when quantities are divided."],
    [num("uni-1", "main", r`In a vernier calliper 20 vernier divisions equal 19 main divisions of 1 mm. With the jaws closed, the 3rd vernier division coincides (positive zero error). For a rod, the main scale reads 24 mm and the 7th division coincides. Find the length in mm.`, 24.2, r`1. Least count $=1-\frac{19}{20}=0.05$ mm.
2. Zero error $=+3\times0.05=0.15$ mm.
3. Reading $=24+7\times0.05=24.35$ mm.
4. Length $=24.35-0.15=24.2$ mm.`),
      num("uni-2", "advanced", r`For a wire, $R$ is known to $2\%$, its length to $0.5\%$, and its diameter is $0.50\pm0.01$ mm. Find the greatest percentage error in its resistivity.`, 6.5, r`1. $\rho=\frac{\pi d^2R}{4L}$.
2. Diameter: $\frac{0.01}{0.50}=2\%$, counted twice: $4\%$.
3. Total $=4+2+0.5=6.5\%$.`)]),
  note("phy11-ch02", "Graphs, free fall with a condition on one second, and acceleration that depends on v or x.",
    [["Which tool", r`Constant $a$: the three equations. Otherwise $a=\frac{dv}{dt}=v\frac{dv}{dx}$; separate and integrate.`, r`In the $n$th second: $s=u+\frac a2(2n-1)$.`, "Slope of x–t is v; slope of v–t is a; area under v–t is displacement."],
      ["Relative motion", r`Two bodies under gravity: relative acceleration is $0$, so they separate at a steady speed.`, r`They just avoid hitting when $u_{rel}^2=2a_{rel}d$.`]],
    [["a depends on v, distance wanted", r`$v\frac{dv}{dx}=a(v)$.`], ["a depends on v, time wanted", r`$\frac{dv}{dt}=a(v)$.`], ["“in the last second”", r`distance in $t$ minus distance in $t-1$.`]],
    ["Distance and displacement differ once the velocity changes sign.", "Choose one positive direction and keep it."],
    [num("kin-1", "main", r`A stone falls from rest and covers $\frac7{16}$ of the height in its last second. Find the height in m ($g=10\ \mathrm{m/s^2}$).`, 80, r`1. $\frac{t^2-(t-1)^2}{t^2}=\frac7{16}$, so $7t^2-32t+16=0$.
2. $t=4$ s (the other root is below 1 s).
3. $h=\frac12\cdot10\cdot16=80$ m.`),
      num("kin-2", "advanced", r`A particle starts at $16$ m/s and slows with $a=-2\sqrt v$ (SI units). Find the distance in m it covers before it stops, to one decimal place.`, [21.3, 21.4], r`1. $v\frac{dv}{dx}=-2\sqrt v$, so $\sqrt v\,dv=-2\,dx$.
2. $\frac23v_0^{3/2}=2x$.
3. $x=\frac{64}3\approx21.3$ m.`)]),
  note("phy11-ch03", "Projectiles, relative velocity (river, rain) and circular motion, often in vectors.",
    [["Projectile", r`$T=\frac{2u\sin\theta}g$, $H=\frac{u^2\sin^2\theta}{2g}$, $R=\frac{u^2\sin2\theta}g$. Angles $\theta$ and $90^\circ-\theta$ share a range: $R=4\sqrt{H_1H_2}$.`, r`$y=x\tan\theta\left(1-\frac xR\right)$: quick when the range is known.`, r`On a slope $\alpha$: take axes along and across it. Range up $=\frac{2u^2\sin(\theta-\alpha)\cos\theta}{g\cos^2\alpha}$.`],
      ["Relative and circular", r`River: shortest time, head straight across; shortest path, $\sin\phi=\frac{v_r}{v_b}$ upstream.`, r`Circle: $a_c=\frac{v^2}r$, $a_t=\frac{dv}{dt}$, total $\sqrt{a_c^2+a_t^2}$.`, r`Radius of curvature $=\frac{v^2}{a_\perp}$.`]],
    [["velocity at right angles to the first one", r`$\vec v\cdot\vec u=0$.`], ["two projectiles meet", "use relative motion: it is a straight line."], ["rain and a walking person", r`$\vec v_{rain}-\vec v_{man}$.`]],
    ["At the top, the speed is not zero; only the vertical part is.", "The angle on a slope may be given from the ground or from the slope."],
    [num("pro2-1", "main", r`With the same speed, two projectiles have the same range and reach heights $5$ m and $20$ m. Find the range in m.`, 40, r`1. Same range: angles $\theta$ and $90^\circ-\theta$.
2. $H_1H_2=\left(\frac{u^2\sin\theta\cos\theta}{2g}\right)^2=\frac{R^2}{16}$.
3. $R=4\sqrt{100}=40$ m.`),
      num("pro2-2", "advanced", r`A ball is thrown at $20$ m/s, at $60^\circ$ to the horizontal, up a slope of $30^\circ$. Find how far along the slope it lands, in m, to one decimal place ($g=10$).`, [26.6, 26.7], r`1. Across the slope: $u_\perp=20\sin30^\circ=10$, $g_\perp=10\cos30^\circ$, so $T=\frac{2}{\cos30^\circ}=2.31$ s.
2. Horizontal distance $=20\cos60^\circ\times T=23.1$ m.
3. Along the slope: $\frac{23.1}{\cos30^\circ}=26.7$ m.`)]),
  note("phy11-ch04", "Connected blocks, friction limits, and frames that accelerate. Advanced adds moving wedges.",
    [["Steps that never fail", "Draw each body alone. Mark every force. Write one equation along the motion and one across it.", r`String and contact conditions link the accelerations: differentiate the length twice.`, r`In an accelerating frame add $-m\vec a$ to every body.`],
      ["Friction", r`Static friction takes any value up to $\mu_sN$. First find what is needed, then compare.`, r`Two stacked blocks move together while $a\le\frac{\mu N}{m}$ for the block that friction drives.`, r`Least force to move a block on a floor: $\frac{\mu mg}{\sqrt{1+\mu^2}}$, pulling at $\tan\theta=\mu$.`, r`Banked road: $\tan\theta=\frac{v^2}{rg}$ with no friction.`]],
    [["“largest force so that they do not slip”", "set friction to its limit on the driven block."], ["block held on a moving wedge", "go to the wedge's frame."], ["massless pulley", "total force on it is zero."]],
    [r`$N$ is not always $mg$: a pull at an angle changes it.`, "Friction opposes slipping between the surfaces, not always the motion."],
    [num("law-1", "main", r`A $2$ kg block rests on a $3$ kg block on a smooth floor. $\mu=0.4$ between them. Find the greatest horizontal force in N on the **lower** block for which both move together ($g=10$).`, 20, r`1. Friction moves the upper block: $a_{max}=\mu g=4\ \mathrm{m/s^2}$.
2. $F=(2+3)\times4=20$ N.`),
      num("law-2", "advanced", r`Find the least force in N, in any direction, that can just move a $10$ kg block on a floor with $\mu=0.75$ ($g=10$).`, 60, r`1. Pull at angle $\theta$: $F\cos\theta=\mu(mg-F\sin\theta)$.
2. $F=\frac{\mu mg}{\cos\theta+\mu\sin\theta}$; the bottom is greatest, $\sqrt{1+\mu^2}=1.25$.
3. $F=\frac{75}{1.25}=60$ N.`)]),
  note("phy11-ch05", "Work by a variable force, the work–energy theorem, vertical circles and collisions.",
    [["Energy", r`$W=\int\vec F\cdot d\vec r$ and $W_{all}=\Delta K$. Use it whenever time is not asked.`, r`$F=-\frac{dU}{dx}$. Stable equilibrium: $U$ is least.`, r`Power $=\vec F\cdot\vec v$. At constant power from rest: $v\propto\sqrt t$, $x\propto t^{3/2}$.`],
      ["Vertical circle", r`String: $v_{bottom}\ge\sqrt{5gr}$, $v_{top}\ge\sqrt{gr}$. Rod: $v_{bottom}\ge2\sqrt{gr}$. Tension bottom − top $=6mg$.`],
      ["Collisions", r`Momentum always; $e=\frac{\text{speed of separation}}{\text{speed of approach}}$.`, r`Energy lost head-on: $\frac12\frac{m_1m_2}{m_1+m_2}(1-e^2)u_{rel}^2$.`, r`Ball dropped from $h$: after $n$ bounces $h_n=e^{2n}h$.`]],
    [["largest compression of a spring between two blocks", "both have the same velocity then."], ["force given as a function of x", "area or integral gives the kinetic energy."], ["elastic, equal masses", "they exchange velocities along the line of contact."]],
    ["Work depends on the frame; the theorem holds in each frame.", "In a collision, energy may be lost even when momentum is conserved."],
    [num("wor-1", "main", r`A force $F=3x^2+2x$ (N) acts on a $1.5$ kg body along $x$. It starts from rest at $x=0$ on a smooth floor. Find its speed in m/s at $x=2$ m.`, 4, r`1. $W=\int_0^2(3x^2+2x)dx=8+4=12$ J.
2. $\frac12\cdot1.5\,v^2=12$, so $v=4$ m/s.`),
      num("wor-2", "advanced", r`A $1$ kg ball at $6$ m/s hits a $2$ kg ball at rest, head-on, with $e=0.5$. Find the kinetic energy lost, in J.`, 9, r`1. Momentum: $v_1+2v_2=6$. Restitution: $v_2-v_1=3$.
2. $v_2=3,\ v_1=0$.
3. Lost: $18-\frac12\cdot2\cdot9=9$ J.`)]),
  note("phy11-ch07", "g at a height or depth, satellites and escape. Usually one direct question in Main.",
    [["g and potential", r`Height: $g_h=\frac{g}{(1+h/R)^2}$. Depth: $g_d=g\left(1-\frac dR\right)$.`, r`$U=-\frac{GMm}r$. Inside a shell the field is $0$ and the potential is constant.`, r`Centre of a uniform sphere: $V=-\frac{3GM}{2R}$.`],
      ["Orbits", r`$v=\sqrt{\frac{GM}r}$, $T^2=\frac{4\pi^2r^3}{GM}$, $E=-\frac{GMm}{2r}$, $K=-E$, $U=2E$.`, r`Escape: $v_e=\sqrt{\frac{2GM}R}=\sqrt2\,v_{orbit}$ near the surface.`, r`Ellipse: $r_pv_p=r_av_a$ and $E=-\frac{GMm}{2a}$.`]],
    [["energy to put a satellite in orbit", r`$E_{orbit}-E_{surface}$.`], [r`thrown up at $kv_e$`, r`$\frac hR=\frac{k^2}{1-k^2}$.`], ["period at a new radius", r`$T\propto r^{3/2}$.`]],
    [r`$mgh$ works only for $h\ll R$.`, r`The distance in every formula is from the centre, $r=R+h$.`],
    [num("gra-1", "main", r`The least energy to put a satellite of mass $m$ from the Earth's surface into a circular orbit at height $R$ is $x\,mgR$. Find $x$ (ignore the spin of the Earth).`, 0.75, r`1. Surface: $E=-mgR$.
2. Orbit at $r=2R$: $E=-\frac{GMm}{4R}=-\frac{mgR}4$.
3. Difference $=\frac34mgR$.`),
      num("gra-2", "advanced", r`A body is thrown straight up from the surface at $0.6$ of the escape speed. It reaches height $h$. Find $\frac hR$ to two decimal places.`, [0.56, 0.57], r`1. $\frac12m(0.36)\frac{2GM}R-\frac{GMm}R=-\frac{GMm}{R+h}$.
2. $1-0.36=\frac R{R+h}$.
3. $\frac hR=\frac{0.36}{0.64}=0.5625$.`)]),
  note("phy11-ch08", "Young's modulus, energy in a stretched wire and thermal stress. Short and direct.",
    [["Formulas", r`$Y=\frac{F/A}{\Delta L/L}$, $B=-\frac{\Delta P}{\Delta V/V}$, $\eta=\frac{F/A}\theta$.`, r`Energy per volume $=\frac12\times$ stress $\times$ strain. Energy $=\frac12F\Delta L$.`, r`A wire acts as a spring with $k=\frac{YA}L$.`],
      ["Extra cases", r`Hanging by its own weight: $\Delta L=\frac{\rho gL^2}{2Y}$.`, r`Ends fixed and heated: stress $=Y\alpha\Delta T$ (no length in it).`, r`Two wires in series: same force. In parallel: same extension.`]],
    [["same material, same volume", r`$\Delta L\propto L^2$ at the same load.`], ["steel and copper joined end to end", "equal tension, add extensions."], ["slope of stress–strain", r`it is $Y$; check which axis is which.`]],
    ["Use radius or diameter as given: area goes as its square.", "Breaking force does not depend on length; breaking stress belongs to the material."],
    [num("sol-1", "main", r`A wire of length $2$ m and area $10^{-6}\ \mathrm{m^2}$ ($Y=2\times10^{11}$ Pa) is stretched by $100$ N. Find the energy stored in mJ.`, 50, r`1. $\Delta L=\frac{100\times2}{10^{-6}\times2\times10^{11}}=10^{-3}$ m.
2. $U=\frac12\times100\times10^{-3}=0.05$ J $=50$ mJ.`),
      num("sol-2", "advanced", r`A steel rod $10$ m long ($\rho=8000\ \mathrm{kg/m^3}$, $Y=2\times10^{11}$ Pa) hangs from one end. Find how much its own weight stretches it, in μm ($g=10$).`, 20, r`1. The pull at distance $x$ from the free end is $\rho Agx$.
2. $\Delta L=\int_0^L\frac{\rho gx}Ydx=\frac{\rho gL^2}{2Y}$.
3. $=\frac{8000\times10\times100}{4\times10^{11}}=2\times10^{-5}$ m $=20$ μm.`)]),
  note("phy11-ch09", "Bernoulli, buoyancy, terminal speed and surface tension. Advanced mixes two of them.",
    [["Rest and motion", r`$P=P_0+\rho gh$. Floating: weight $=$ weight of liquid displaced.`, r`$A_1v_1=A_2v_2$ and $P+\frac12\rho v^2+\rho gh=$ constant.`, r`Hole at depth $h$ in a tank filled to $H$: $v=\sqrt{2gh}$, range $2\sqrt{h(H-h)}$, greatest at $h=\frac H2$.`],
      ["Viscosity and surface", r`$v_t=\frac{2r^2(\rho-\sigma)g}{9\eta}$.`, r`Extra pressure: drop $\frac{2T}r$, soap bubble $\frac{4T}r$. Capillary rise $\frac{2T\cos\theta}{\rho gr}$.`, r`Surface energy $=T\times$ area; $n$ small drops into one: $R=n^{1/3}r$.`]],
    [["drops join", "volume is conserved; area falls; energy is released."], ["two bubbles share a wall", r`$\frac1r=\frac1{r_1}-\frac1{r_2}$.`], ["lift in an accelerating tank", r`replace $g$ by the effective $g$.`]],
    ["A soap bubble has two surfaces, a drop or an air bubble in water has one.", "Bernoulli joins two points of the same stream."],
    [num("flu-1", "main", r`A tank is filled with water to $5$ m. A small hole is made $1$ m below the surface. How far from the foot of the tank does the water land, in m?`, 4, r`1. $v=\sqrt{2g\times1}$ and the time to fall $4$ m is $\sqrt{\frac{8}g}$.
2. Range $=2\sqrt{1\times4}=4$ m.`),
      num("flu-2", "advanced", r`Two soap bubbles of radii $4$ cm and $6$ cm join so that they share one wall. Find the radius of the shared wall in cm.`, 12, r`1. Extra pressures: $\frac{4T}4$ and $\frac{4T}6$.
2. The wall carries the difference: $\frac{4T}r=4T\left(\frac14-\frac16\right)$.
3. $\frac1r=\frac1{12}$, so $r=12$ cm.`)]),
  note("phy11-ch10", "Mixtures of ice and water, conduction through joined rods, and cooling.",
    [["Heat balance", r`Heat lost $=$ heat gained. First bring everything to $0^\circ$C and see what is left.`, r`Ice: $L=80$ cal/g, $c=0.5$; water $c=1$; steam $L=540$ cal/g.`],
      ["Transfer", r`$\frac{dQ}{dt}=\frac{KA\Delta T}L$, so a rod is a resistance $\frac L{KA}$. Series and parallel as in circuits.`, r`Radiation: $P=e\sigma AT^4$; $\lambda_{max}T=b$.`, r`Cooling: $\frac{T_1-T_2}t=k\left(\frac{T_1+T_2}2-T_s\right)$.`, r`Expansion: $\beta=2\alpha$, $\gamma=3\alpha$.`]],
    [["junction temperature", "currents of heat in and out are equal."], ["ice left over?", r`compare the heat available with $mL$.`], ["time for ice to grow on a lake", r`$t\propto x^2$.`]],
    ["Temperatures in radiation are in kelvin.", "If some ice is left, the final temperature is 0 °C."],
    [num("the-1", "main", r`$100$ g of ice at $-10^\circ$C is put in $200$ g of water at $50^\circ$C. Find the final temperature in °C. ($c_{ice}=0.5$, $L=80$ cal/g)`, 5, r`1. Water cooling to $0^\circ$C gives $200\times50=10000$ cal.
2. Ice needs $100\times0.5\times10+100\times80=8500$ cal to become water at $0^\circ$C.
3. Left: $1500$ cal for $300$ g: $5^\circ$C.`),
      num("the-2", "advanced", r`Two rods of the same size have conductivities $K$ and $2K$ and are joined end to end. The free end of the first is at $100^\circ$C, that of the second at $0^\circ$C. Find the temperature of the joint in °C, to one decimal place.`, [33.3, 33.4], r`1. Same heat current: $K(100-T)=2K(T-0)$.
2. $T=\frac{100}3\approx33.3^\circ$C.`)]),
  note("phy11-ch11", "P–V diagrams: work, heat in each step and efficiency. Main and Advanced both like cycles.",
    [["First law", r`$Q=\Delta U+W$ with $W=\int P\,dV$ (work by the gas). $\Delta U=nC_V\Delta T$ always.`, r`Isobaric: $Q:\Delta U:W=\gamma:1:(\gamma-1)$.`, r`Adiabatic: $PV^\gamma$, $TV^{\gamma-1}$ constant; $W=\frac{P_1V_1-P_2V_2}{\gamma-1}$.`, r`Process $PV^x$: $C=C_V+\frac{R}{1-x}$.`],
      ["Cycles", r`$\Delta U=0$; net work $=$ area; $\eta=\frac{W}{Q_{in}}$, where $Q_{in}$ adds only the steps that take heat.`, r`Carnot: $\eta=1-\frac{T_2}{T_1}$; refrigerator $\frac{T_2}{T_1-T_2}$.`]],
    [["straight line on a P–V graph", r`$T$ is greatest where $PV$ is greatest.`], ["rectangle cycle", "heat enters on the left (up) and top (right) sides."], ["slope of adiabat and isotherm", r`ratio $\gamma$.`]],
    [r`$Q_{in}$ is not the net heat.`, r`In physics $W$ is work done by the gas; in chemistry it is work on the gas.`],
    [num("thp-1", "main", r`A diatomic ideal gas takes in $70$ J at constant pressure. Find the work it does in J.`, 20, r`1. $\gamma=\frac75$: $Q:\Delta U:W=7:5:2$.
2. $W=\frac27\times70=20$ J.`),
      num("thp-2", "advanced", r`A monatomic ideal gas goes round a rectangle on the $P$–$V$ graph with corners $(P_0,V_0)$, $(2P_0,V_0)$, $(2P_0,2V_0)$, $(P_0,2V_0)$. Find its efficiency in percent, to one decimal place.`, [15.3, 15.4], r`1. Work $=P_0V_0$.
2. Heat in: constant volume $\frac32P_0V_0$; constant pressure $\frac52(2P_0)(V_0)=5P_0V_0$. Total $6.5P_0V_0$.
3. $\eta=\frac1{6.5}=15.4\%$.`)]),
  note("phy11-ch12", "Speeds of molecules, energy per molecule and mixtures of gases.",
    [["Formulas", r`$v_{rms}=\sqrt{\frac{3RT}M}$, $v_{avg}=\sqrt{\frac{8RT}{\pi M}}$, $v_{mp}=\sqrt{\frac{2RT}M}$.`, r`Energy: $\frac f2kT$ per molecule; translational part $\frac32kT$ for every gas.`, r`$C_V=\frac f2R$, $\gamma=1+\frac2f$: $\frac53$ (mono), $\frac75$ (di), $\frac43$ (many atoms, rigid).`],
      ["Mixtures and paths", r`$C_V=\frac{n_1C_{V1}+n_2C_{V2}}{n_1+n_2}$, then $\gamma=1+\frac R{C_V}$.`, r`Mean free path $\lambda=\frac{kT}{\sqrt2\,\pi d^2P}$.`]],
    [["same rms speed for two gases", r`$\frac TM$ is equal.`], ["insulated vessel stopped suddenly", r`kinetic energy turns into $nC_V\Delta T$.`]],
    ["M is in kg/mol.", r`Average $\gamma$ values? Never. Average $C_V$.`],
    [num("ktg-1", "main", r`$2$ mol of helium and $3$ mol of oxygen (rigid) are mixed. Find $\gamma$ of the mixture to two decimal places.`, [1.47, 1.48], r`1. $C_V=\frac{2(1.5)+3(2.5)}5R=2.1R$.
2. $\gamma=\frac{3.1}{2.1}\approx1.48$.`),
      num("ktg-2", "advanced", r`At what temperature in K do oxygen molecules have the same rms speed as hydrogen molecules at $300$ K?`, 4800, r`1. $\frac{T_O}{32}=\frac{300}2$.
2. $T_O=4800$ K.`)]),
  note("phy11-ch13", "Time between two positions, energy, and finding ω of a small oscillation.",
    [["Describe it", r`$x=A\sin(\omega t+\phi)$, $v=\omega\sqrt{A^2-x^2}$, $a=-\omega^2x$.`, r`The circle picture turns time into angle: centre to $\frac A2$ takes $\frac T{12}$, $\frac A2$ to $A$ takes $\frac T6$.`, r`$K+U=\frac12m\omega^2A^2$; they change at twice the frequency.`],
      [r`Find $\omega$`, r`Force method: $F=-kx$ near equilibrium. Energy method: differentiate the total energy.`, r`Spring $2\pi\sqrt{\frac mk}$, simple pendulum $2\pi\sqrt{\frac l{g_{eff}}}$, rigid body $2\pi\sqrt{\frac I{mgd}}$.`, r`Springs cut: $k\propto\frac1l$. Two blocks: use $\mu=\frac{m_1m_2}{m_1+m_2}$.`]],
    [["mass added or removed while moving", "at the centre: momentum is conserved. At the end: the amplitude stays."], ["two motions along one line", "add them as arrows with the phase angle."], ["pendulum in a lift or a liquid", r`change $g$ to the effective value.`]],
    ["Time from 0 to A/2 is not half of the time from 0 to A.", r`The equilibrium point may shift when a constant force is added; $\omega$ does not.`],
    [num("osc-1", "main", r`A particle in SHM has period $6$ s. Find the shortest time in s from the centre to half of the amplitude.`, 0.5, r`1. $\sin\omega t=\frac12$, so $\omega t=\frac\pi6$.
2. $t=\frac T{12}=0.5$ s.`),
      num("osc-2", "advanced", r`A $3$ kg block on a spring oscillates with amplitude $10$ cm on a smooth floor. As it passes the centre, a $1$ kg lump of clay falls on it and sticks. Find the new amplitude in cm, to one decimal place.`, [8.6, 8.7], r`1. Momentum along the floor: $v'=\frac34v$.
2. $\frac12kA'^2=\frac12(4)v'^2$ and $\frac12kA^2=\frac12(3)v^2$.
3. $\frac{A'}A=\sqrt{\frac34}$, so $A'=8.66$ cm.`)]),
  note("phy11-ch14", "Standing waves in strings and pipes, beats and the Doppler effect.",
    [["Waves on strings and pipes", r`$v=\sqrt{\frac T\mu}$; string and open pipe: $f_n=\frac{nv}{2L}$; closed pipe: $f=\frac{(2n-1)v}{4L}$.`, r`Resonance tube: $v=2f(l_2-l_1)$; this removes the end correction.`, r`$y=f(ax\pm bt)$ moves with speed $\frac ba$; $+$ means towards $-x$.`],
      ["Sound", r`Beats $=|f_1-f_2|$. Level: $10\log_{10}\frac I{I_0}$ dB.`, r`Doppler: $f'=f\frac{v\pm v_o}{v\mp v_s}$. Top sign when they approach. A wall is first an observer, then a source.`]],
    [["beats increase when the string is tightened", "the string had the higher frequency."], ["echo from a wall heard by the driver", r`$f'=f\frac{v+u}{v-u}$.`], ["same overtone in two pipes", "write both lengths in quarter waves."]],
    ["The first overtone of a closed pipe is the third harmonic.", "Waxing a fork lowers its frequency; filing raises it."],
    [num("wav-1", "main", r`A $256$ Hz fork gives $4$ beats per second with a string. When the string is tightened a little, the beats become faster. Find the first frequency of the string in Hz.`, 260, r`1. The string is at $252$ or $260$ Hz.
2. Tightening raises it. Beats grow only if it was already above $256$.
3. $260$ Hz.`),
      num("wav-2", "advanced", r`A car moves at $20$ m/s towards a wall and sounds a $640$ Hz horn. Speed of sound is $340$ m/s. How many beats per second does the driver hear between the horn and its echo?`, 80, r`1. Echo: $f'=640\times\frac{340+20}{340-20}=720$ Hz.
2. Beats $=720-640=80$ per second.`)]),
  note("phy12-ch01", "Fields by Gauss's law, points of zero field, and dipoles.",
    [["Gauss", r`$\oint\vec E\cdot d\vec A=\frac{q_{in}}{\epsilon_0}$. Sheet $\frac\sigma{2\epsilon_0}$, line $\frac\lambda{2\pi\epsilon_0r}$, uniform sphere inside $\frac{\rho r}{3\epsilon_0}$.`, r`Charge at a corner, edge or face of a cube: complete the picture with more cubes (8, 4 or 2).`, r`A hollow in a uniform sphere has a uniform field $\frac{\rho\vec a}{3\epsilon_0}$.`],
      ["Point charges and dipoles", r`Ring on its axis: $E=\frac{kQx}{(x^2+R^2)^{3/2}}$, greatest at $x=\frac R{\sqrt2}$.`, r`Dipole: axis $\frac{2kp}{r^3}$, equator $\frac{kp}{r^3}$; $\tau=pE\sin\theta$, $U=-pE\cos\theta$.`]],
    [[r`$\rho$ depends on $r$`, r`$q_{in}=\int\rho\,4\pi r^2dr$.`], ["no field at a point between charges", "set sizes equal; same-sign charges: the point is between them."], ["symmetric set with one charge missing", "put it back, then add the opposite charge."]],
    ["Zero flux does not mean zero field.", "On a conductor's surface E is σ/ε₀, for a sheet σ/2ε₀."],
    [num("els-1", "main", r`Charges $q$ and $4q$ are $30$ cm apart. How far from $q$ (in cm) is the field zero?`, 10, r`1. Between them: $\frac q{x^2}=\frac{4q}{(30-x)^2}$.
2. $30-x=2x$, so $x=10$ cm.`),
      num("els-2", "advanced", r`A solid sphere of radius $R$ has charge density $\rho=kr$. Find $E\left(\frac R2\right)\div E(R)$.`, 0.25, r`1. $q_{in}=\int_0^rkr\cdot4\pi r^2dr=\pi kr^4$.
2. $E=\frac{q_{in}}{4\pi\epsilon_0r^2}\propto r^2$.
3. The ratio is $\frac14$.`)]),
  note("phy12-ch02", "Capacitor networks, dielectrics and energy changes. One question in nearly every paper.",
    [["Potential", r`$V=\frac{kq}r$ adds as a number. $E=-\frac{dV}{dr}$. Inside a conductor $V$ is constant.`, r`Energy of charges: add $\frac{kq_iq_j}{r_{ij}}$ over pairs.`, r`Spheres joined by a wire: same $V$, so $q\propto R$ and $\sigma\propto\frac1R$.`],
      ["Capacitors", r`$C=\frac{\epsilon_0A}d$; slab of thickness $t$: $C=\frac{\epsilon_0A}{d-t+t/K}$.`, r`Two charged capacitors joined: $V=\frac{C_1V_1+C_2V_2}{C_1+C_2}$, loss $\frac12\frac{C_1C_2}{C_1+C_2}(V_1-V_2)^2$.`, r`$U=\frac12CV^2=\frac{Q^2}{2C}$; energy per volume $\frac12\epsilon_0E^2$.`]],
    [["battery stays connected", r`$V$ is fixed: use $\frac12CV^2$.`], ["battery removed", r`$Q$ is fixed: use $\frac{Q^2}{2C}$.`], ["balanced bridge of capacitors", "drop the middle one."]],
    ["When plates of opposite sign are joined, subtract the charges.", "The battery gives QV; only half is stored, half is lost as heat."],
    [num("cap-1", "main", r`A $2\ \mathrm{\mu F}$ capacitor charged to $100$ V is joined to an uncharged $3\ \mathrm{\mu F}$ capacitor. Find the energy lost in mJ.`, 6, r`1. Start: $\frac12\times2\times10^{-6}\times10^4=10$ mJ.
2. Charge $200\ \mathrm{\mu C}$ on $5\ \mathrm{\mu F}$: $V=40$ V, energy $4$ mJ.
3. Lost: $6$ mJ.`),
      num("cap-2", "advanced", r`A slab with $K=3$ and half the thickness of the gap is put between the plates of a capacitor of capacitance $C$. The new capacitance is $xC$. Find $x$.`, 1.5, r`1. The gap now acts as $\frac d2+\frac d{2\times3}=\frac{2d}3$.
2. $C'=\frac{\epsilon_0A}{2d/3}=1.5C$.`)]),
  note("phy12-ch03", "Equivalent resistance, cells in groups, meters and bridges. Two questions in many papers.",
    [["Networks", r`Kirchhoff: currents at a joint add to $0$; voltages round a loop add to $0$.`, "Points at equal potential can be joined or cut. Use symmetry first.", r`Cells in parallel: $E=\frac{\sum E_i/r_i}{\sum1/r_i}$, $r=\frac1{\sum1/r_i}$.`, r`Endless ladder: adding one more step changes nothing.`],
      ["Meters and heat", r`Greatest power in $R$ when $R=r$: $\frac{E^2}{4r}$.`, r`Bridge: $\frac PQ=\frac RS$. Ammeter: small shunt; voltmeter: large series resistance.`, r`$\rho=\rho_0(1+\alpha\Delta T)$, $v_d=\frac I{neA}$. Stretched to $n$ times the length: $R\to n^2R$.`]],
    [["steady state with a capacitor", "no current through it; find its voltage from the rest."], ["bulbs with ratings", r`$R=\frac{V^2}P$. In series the weaker bulb glows brighter.`], ["current through one branch of a big network", "replace the rest by one cell and one resistance."]],
    ["A cell being charged has terminal voltage E + Ir.", "Two wires with different materials in series have the same current, not the same voltage."],
    [num("cur-1", "main", r`A $12$ V cell ($1\ \Omega$) and a $6$ V cell ($0.5\ \Omega$) are joined in parallel with the same polarity. Find the emf of the pair in V.`, 8, r`1. $E=\frac{12/1+6/0.5}{1/1+1/0.5}$.
2. $=\frac{24}3=8$ V.`),
      num("cur-2", "advanced", r`An endless ladder has $1\ \Omega$ in each series arm (one side only) and $1\ \Omega$ in each shunt arm. Find the resistance between its first two terminals in Ω, to two decimal places.`, [1.61, 1.62], r`1. One step plus the same ladder: $R=1+\frac{R}{1+R}$.
2. $R^2-R-1=0$.
3. $R=\frac{1+\sqrt5}2\approx1.62\ \Omega$.`)]),
  note("phy12-ch05", "Energy and torque of a magnet, and dia-, para- and ferromagnetism. Small but easy.",
    [["Magnet in a field", r`$\tau=MB\sin\theta$, $U=-MB\cos\theta$, $W=MB(\cos\theta_1-\cos\theta_2)$, $T=2\pi\sqrt{\frac I{MB}}$.`, r`Cut across its length: $M$ halves. Cut along its length: $M$ halves too, but the pole spacing stays.`],
      ["Materials", r`$\vec B=\mu_0(\vec H+\vec M)$, $\chi=\frac MH$, $\mu_r=1+\chi$.`, r`Diamagnetic: small negative $\chi$, no change with $T$. Paramagnetic: small positive, $\chi=\frac CT$. Ferromagnetic: large; above the Curie point $\chi=\frac C{T-T_c}$.`, r`Soft iron: thin loop, electromagnets. Steel: wide loop, permanent magnets.`]],
    [["work to turn a magnet, then torque there", r`divide the two formulas to remove $MB$.`], ["a wire magnet bent into an arc", "pole strength stays, distance changes."]],
    [r`$\theta$ is measured from the field direction.`, "A superconductor has χ = −1."],
    [num("mgm-1", "main", r`The work needed to turn a magnet from along the field to $60^\circ$ is $2$ J. Find the torque needed to hold it there, in N m, to two decimal places.`, [3.46, 3.47], r`1. $W=MB(1-\cos60^\circ)=\frac{MB}2$, so $MB=4$ J.
2. $\tau=4\sin60^\circ=3.46$ N m.`),
      num("mgm-2", "advanced", r`A paramagnetic salt has $\chi=1.2\times10^{-5}$ at $300$ K. Its value at $200$ K is $x\times10^{-5}$. Find $x$.`, 1.8, r`1. $\chi\propto\frac1T$.
2. $1.2\times\frac{300}{200}=1.8$.`)]),
  note("phy12-ch06", "Changing flux, moving and turning rods, and L–R circuits.",
    [["EMF", r`$e=-N\frac{d\phi}{dt}$; charge that flows $=\frac{\Delta\phi}R$, whatever the time taken.`, r`Moving rod: $Bvl$; turning about one end: $\frac12B\omega L^2$.`, r`Rod on rails: force to keep it moving $=\frac{B^2l^2v}R$.`, r`Field changing inside a cylinder: $E=\frac r2\frac{dB}{dt}$ inside, $\frac{R^2}{2r}\frac{dB}{dt}$ outside.`],
      ["Inductance", r`$e=-L\frac{dI}{dt}$, $U=\frac12LI^2$, solenoid $L=\mu_0n^2Al$.`, r`Growth $I=I_0(1-e^{-t/\tau})$, decay $I=I_0e^{-t/\tau}$ with $\tau=\frac LR$.`, r`At the first instant a coil blocks; after a long time it is a plain wire.`]],
    [["“just after closing” and “after a long time”", "open circuit, then short circuit."], ["charge through a galvanometer", r`$\frac{\Delta\phi}R$.`], ["two coils", r`$M=\frac{\phi_2}{I_1}$; choose the easier coil to carry the current.`]],
    ["Lenz: the current opposes the change, not the field.", "The flux uses the angle with the normal, not with the plane."],
    [num("emi-1", "main", r`A $1$ m rod turns about one end at $20$ rad/s at right angles to a $0.5$ T field. Find the emf between its ends in V.`, 5, r`1. $e=\frac12B\omega L^2=\frac12\times0.5\times20\times1=5$ V.`),
      num("emi-2", "advanced", r`A $2$ H coil with $4\ \Omega$ resistance is joined to a $12$ V battery. Find the energy in its field in J at $t=\frac LR\ln2$.`, 2.25, r`1. Final current $=3$ A. At this time $I=3(1-\frac12)=1.5$ A.
2. $U=\frac12\times2\times1.5^2=2.25$ J.`)]),
  note("phy12-ch07", "LCR circuits: impedance, power factor and resonance.",
    [["Series LCR", r`$Z=\sqrt{R^2+(X_L-X_C)^2}$, $X_L=\omega L$, $X_C=\frac1{\omega C}$, $\tan\phi=\frac{X_L-X_C}R$.`, r`$P=V_{rms}I_{rms}\cos\phi=I_{rms}^2R$, $\cos\phi=\frac RZ$.`, r`Resonance: $\omega_0=\frac1{\sqrt{LC}}$, $Z=R$, $Q=\frac{\omega_0L}R=\frac{\omega_0}{\Delta\omega}$.`],
      ["Mean values and devices", r`$I_{rms}=\sqrt{\text{mean of }I^2}$. For $a+b\sin\omega t$: $\sqrt{a^2+\frac{b^2}2}$.`, r`Transformer: $\frac{V_2}{V_1}=\frac{N_2}{N_1}$; ideal: $V_1I_1=V_2I_2$.`, r`LC circuit: charge oscillates at $\frac1{\sqrt{LC}}$.`]],
    [["a coil tested with DC and AC", r`DC gives $R$; AC gives $Z$.`], ["current in phase with voltage", r`resonance: $X_L=X_C$.`], ["voltages across L, C and R given", r`$V=\sqrt{V_R^2+(V_L-V_C)^2}$.`]],
    ["Given values are rms unless the question says peak.", "Voltages in an AC circuit do not add as plain numbers."],
    [num("ac-1", "main", r`A series circuit has $R=30\ \Omega$, $X_L=80\ \Omega$, $X_C=40\ \Omega$ and a $200$ V (rms) supply. Find the average power in W.`, 480, r`1. $Z=\sqrt{30^2+40^2}=50\ \Omega$, so $I=4$ A.
2. $P=I^2R=16\times30=480$ W.`),
      num("ac-2", "advanced", r`A coil takes $4$ A from a $12$ V battery and $2.4$ A from a $12$ V AC supply. Find its reactance in Ω.`, 4, r`1. DC: $R=3\ \Omega$. AC: $Z=5\ \Omega$.
2. $X_L=\sqrt{25-9}=4\ \Omega$.`)]),
  note("phy12-ch08", "Relation between E and B, direction of travel, intensity and the order of the spectrum.",
    [["The wave", r`$E_0=cB_0$; $\vec E\times\vec B$ gives the direction of travel; $c=\frac1{\sqrt{\mu_0\epsilon_0}}$.`, r`In a medium $v=\frac c{\sqrt{\mu_r\epsilon_r}}$.`, r`Intensity $=\frac12\epsilon_0E_0^2c$, shared equally by the two fields.`, r`Displacement current $=\epsilon_0\frac{d\phi_E}{dt}$.`],
      ["Pressure and spectrum", r`Absorbed: $\frac Ic$; reflected: $\frac{2I}c$.`, r`Rising frequency: radio, micro, infrared, visible, ultraviolet, X-rays, gamma.`]],
    [[r`$\vec E$ given as a function of $kx-\omega t$`, r`direction $+x$; find $\vec B$ with $\hat n\times\vec E$.`], ["part reflected, part absorbed", r`$F=(1+r)\frac Pc$.`]],
    ["E and B are in phase in a free wave.", "Use peak with peak, rms with rms."],
    [num("emw-1", "main", r`In a plane wave in vacuum $E_0=60$ V/m. $B_0=x\times10^{-7}$ T. Find $x$.`, 2, r`1. $B_0=\frac{E_0}c=\frac{60}{3\times10^8}=2\times10^{-7}$ T.`),
      num("emw-2", "advanced", r`A $30$ W beam falls straight on a surface that reflects $70\%$ and absorbs the rest. The force is $x\times10^{-7}$ N. Find $x$.`, 1.7, r`1. Absorbed light gives $\frac Pc$ per watt; reflected light gives twice as much.
2. $F=(1+0.7)\frac{30}{3\times10^8}=1.7\times10^{-7}$ N.`)]),
  note("phy12-ch10", "Young's experiment with a change: two colours, a thin sheet, or a liquid. Plus polarisation.",
    [["Interference", r`Width $\beta=\frac{\lambda D}d$. Bright: path $n\lambda$; dark: $(n-\frac12)\lambda$.`, r`$I=4I_0\cos^2\frac\phi2$, $\phi=\frac{2\pi}\lambda\Delta x$. Unequal: $I=I_1+I_2+2\sqrt{I_1I_2}\cos\phi$.`, r`Thin sheet: shift $\frac{(\mu-1)tD}d$, which is $\frac{(\mu-1)t}\lambda$ fringes. In a liquid $\beta\to\frac\beta\mu$.`],
      ["Diffraction and polarisation", r`Single slit: dark at $a\sin\theta=n\lambda$; centre width $\frac{2\lambda D}a$.`, r`Malus: $I=I_0\cos^2\theta$; the first polariser halves unpolarised light.`, r`Brewster: $\tan\theta_B=\mu$.`]],
    [["two wavelengths, bright bands coincide", r`$n_1\lambda_1=n_2\lambda_2$ with the smallest whole numbers.`], ["ratio of greatest to least intensity", r`$\left(\frac{\sqrt{I_1}+\sqrt{I_2}}{\sqrt{I_1}-\sqrt{I_2}}\right)^2$.`], ["thin film", r`reflection from a denser medium adds $\frac\lambda2$.`]],
    ["Incoherent sources: add intensities only.", "Phase difference and path difference are not the same number."],
    [num("wop-1", "main", r`In Young's experiment $d=1$ mm and $D=1$ m. Light of $600$ nm and $480$ nm is used together. Find the least distance in mm from the centre where bright bands of both coincide.`, 2.4, r`1. $600n_1=480n_2$, so $n_1=4,\ n_2=5$.
2. $y=\frac{4\times600\times10^{-9}\times1}{10^{-3}}=2.4$ mm.`),
      num("wop-2", "advanced", r`A thin sheet ($\mu=1.5$) in front of one slit moves the pattern by $5$ fringes for $\lambda=600$ nm. Find its thickness in μm.`, 6, r`1. $(\mu-1)t=5\lambda$.
2. $t=\frac{5\times0.6}{0.5}=6$ μm.`)]),
  note("phy12-ch11", "Einstein's equation with two readings, and de Broglie wavelengths of different particles.",
    [["Photoelectric effect", r`$eV_0=\frac{hc}\lambda-\phi$. Use $hc=1240$ eV nm.`, r`Intensity changes the number of electrons; frequency changes their energy.`, r`$V_0$ against $\nu$: slope $\frac he$, the same for all metals.`],
      ["Matter waves", r`$\lambda=\frac hp=\frac h{\sqrt{2mK}}=\frac h{\sqrt{2mqV}}$. Electron: $\lambda=\frac{12.27}{\sqrt V}$ Å.`, r`Thermal: $\lambda=\frac h{\sqrt{3mkT}}$.`, r`Photon: $E=pc$; number per second $=\frac{P\lambda}{hc}$.`]],
    [["two wavelengths and two stopping voltages", r`subtract to remove $\phi$.`], ["same K, same V or same speed?", r`choose the matching form: $\frac1{\sqrt m}$, $\frac1{\sqrt{mq}}$, $\frac1m$.`]],
    ["Doubling the frequency more than doubles the greatest kinetic energy.", "No electrons below the threshold, however bright the light."],
    [num("dua-1", "main", r`Light of $310$ nm falls on a metal with work function $2.5$ eV. Find the stopping potential in V ($hc=1240$ eV nm).`, 1.5, r`1. Photon: $\frac{1240}{310}=4$ eV.
2. $4-2.5=1.5$ eV, so $V_0=1.5$ V.`),
      num("dua-2", "advanced", r`A proton and an alpha particle are accelerated through the same voltage. Find $\frac{\lambda_p}{\lambda_\alpha}$ to two decimal places ($m_\alpha=4m_p$).`, [2.82, 2.83], r`1. $\lambda\propto\frac1{\sqrt{mq}}$.
2. Ratio $=\sqrt{4\times2}=2.83$.`)]),
  note("phy12-ch12", "Bohr model ratios and hydrogen spectrum, including ions like He⁺.",
    [["Bohr", r`$r_n=0.529\frac{n^2}Z$ Å, $v_n\propto\frac Zn$, $E_n=-13.6\frac{Z^2}{n^2}$ eV.`, r`$K=-E$, $U=2E$. $L=\frac{nh}{2\pi}$. Period $\propto\frac{n^3}{Z^2}$, current $\propto\frac{Z^2}{n^3}$.`],
      ["Spectrum", r`$\frac1\lambda=RZ^2\left(\frac1{n_1^2}-\frac1{n_2^2}\right)$. Lyman ($n_1=1$) ultraviolet, Balmer ($2$) visible.`, r`Lines from level $n$ (many atoms): $\frac{n(n-1)}2$.`, r`Closest approach: $\frac{2kZe^2}K$.`]],
    [["same wavelength from He⁺ and H", r`double both $n$ values for $Z=2$.`], ["longest and shortest line", r`longest: next level. Shortest: $n_2=\infty$.`], ["muon or other particle round a nucleus", r`replace $m$ by the reduced mass: $r\propto\frac1m$, $E\propto m$.`]],
    ["A single atom gives at most n − 1 lines.", "Excitation energy and ionisation energy are different."],
    [num("ato-1", "main", r`Find the energy in eV needed to remove the electron of $\mathrm{He^+}$ from $n=2$.`, 13.6, r`1. $E_2=-13.6\times\frac{2^2}{2^2}=-13.6$ eV.
2. So $13.6$ eV.`),
      num("ato-2", "advanced", r`Find the ratio of the longest wavelength of the Lyman series to the longest wavelength of the Balmer series of hydrogen, to two decimal places.`, [0.18, 0.19], r`1. Lyman, $2\to1$: $\frac1\lambda=\frac34R$. Balmer, $3\to2$: $\frac5{36}R$.
2. Ratio $=\frac{5/36}{3/4}=\frac5{27}\approx0.19$.`)]),
  note("phy12-ch13", "Mass defect and Q-value in Main; decay with time mostly in Advanced.",
    [["Energy", r`$1\,u=931.5$ MeV. $Q=(\text{mass before}-\text{mass after})c^2=\sum BE_{after}-\sum BE_{before}$.`, r`$R=1.2A^{1/3}$ fm, so the density is the same for all nuclei.`, r`Binding energy per nucleon is greatest near iron.`],
      ["Decay (Advanced)", r`$N=N_0e^{-\lambda t}=N_0\left(\frac12\right)^{t/T}$, $A=\lambda N$, mean life $\frac1\lambda=1.44T$.`, r`Two ways to decay: $\lambda=\lambda_1+\lambda_2$.`, r`Alpha particle's share of the energy: $\frac{A-4}AQ$.`]],
    [["energy from binding energy per nucleon", "multiply by the number of nucleons first."], ["two samples become equal", r`write both as powers of $\frac12$.`], ["steady state between two decays", r`$\lambda_1N_1=\lambda_2N_2$.`]],
    ["Use atomic masses on both sides or nuclear masses on both sides.", "Half of the half-life does not leave three quarters; it leaves 70.7%."],
    [num("nuc-1", "main", r`Binding energy per nucleon is $1.1$ MeV for $\mathrm{{}^2H}$ and $7.0$ MeV for $\mathrm{{}^4He}$. Find the energy released in MeV when two $\mathrm{{}^2H}$ nuclei form one $\mathrm{{}^4He}$.`, 23.6, r`1. After: $4\times7.0=28$ MeV. Before: $4\times1.1=4.4$ MeV.
2. $Q=23.6$ MeV.`),
      num("nuc-2", "advanced", r`Samples A and B start with $N_A=4N_B$. Their half-lives are $1$ h and $2$ h. After how many hours are the numbers of undecayed nuclei equal?`, 4, r`1. $4\cdot2^{-t}=2^{-t/2}$.
2. $2-t=-\frac t2$, so $t=4$ h.`)]),
  note("phy12-ch14", "Logic gates, Zener regulation and diode circuits. Nearly one in every Main paper.",
    [["Devices", r`n-type: fifth-group atoms give electrons. p-type: third-group atoms give holes. $n_en_h=n_i^2$.`, r`Forward diode conducts; reverse blocks until breakdown. Zener works in breakdown and holds its voltage.`, r`Full-wave rectifier: output frequency is twice the input.`, r`LED: $\lambda=\frac{1240}{E_g}$ nm with $E_g$ in eV.`],
      ["Gates", r`NAND: $\overline{AB}$. NOR: $\overline{A+B}$. XOR: $1$ when the inputs differ.`, r`De Morgan: $\overline{AB}=\bar A+\bar B$, $\overline{A+B}=\bar A\bar B$.`, "NAND or NOR alone can build every gate."]],
    [["a chain of gates", "write the output of each gate, then use De Morgan."], ["Zener with a load", r`$I_Z=\frac{V_{in}-V_Z}{R_s}-\frac{V_Z}{R_L}$.`], ["ideal diodes in a network", "guess which conduct, then check the signs."]],
    ["If the calculated Zener current is negative, it is not in breakdown.", "A p-type crystal is neutral."],
    [num("sem-1", "main", r`A $6$ V Zener diode is fed from $10$ V through $200\ \Omega$. A $1\ \mathrm{k\Omega}$ load is across it. Find the Zener current in mA.`, 14, r`1. Through $200\ \Omega$: $\frac{10-6}{200}=20$ mA.
2. Load: $\frac6{1000}=6$ mA.
3. Zener: $14$ mA.`),
      num("sem-2", "advanced", r`For how many of the 8 input sets $(A,B,C)$ is $Y=\overline{A\cdot B}\cdot(B+C)$ equal to 1?`, 4, r`1. $B+C=1$ for 6 input sets.
2. Of these, $A=B=1$ in 2 sets, where $\overline{AB}=0$.
3. $6-2=4$.`)]),
];
