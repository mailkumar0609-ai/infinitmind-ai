import { r, type JeeNote } from "./types";

export const PHYSICS: JeeNote[] = [
  {
    chapterId: "phy12-ch09",
    asks: "Main asks one or two steps: Snell's law with vectors, prism, telescope, lens pairs. Advanced joins several surfaces in one figure, often with polarisation or a mirror, and the figure holds half of the data.",
    ideas: [
      {
        h: "One sign rule for everything",
        p: [
          "Measure from the pole or the optical centre. Distances along the incoming light are positive, against it negative.",
          r`Mirror: $\frac1v+\frac1u=\frac1f$, $m=-\frac vu$. Thin lens: $\frac1v-\frac1u=\frac1f$, $m=\frac vu$.`,
          r`One curved surface: $\frac{n_2}v-\frac{n_1}u=\frac{n_2-n_1}R$, where $n_1$ is the side the light comes from.`,
          r`Lens maker: $\frac1f=\left(\frac{n_L}{n_M}-1\right)\left(\frac1{R_1}-\frac1{R_2}\right)$. In a medium with $n_M>n_L$ a convex lens diverges.`,
        ],
      },
      {
        h: "Layers, prisms and total reflection",
        p: [
          r`Parallel layers: $n\sin\theta$ is the same in every layer. The layers in between never change the final direction.`,
          r`Prism: $r_1+r_2=A$, $\delta=i+e-A$. At minimum deviation $i=e$, $r=\frac A2$ and $\mu=\frac{\sin\frac{A+\delta_m}2}{\sin\frac A2}$. Thin prism: $\delta=(\mu-1)A$.`,
          r`Total reflection needs light going from dense to rare and $\sin\theta>\frac{n_2}{n_1}$.`,
          r`Brewster: the reflected light is fully polarised when $\tan\theta_B=\frac{n_2}{n_1}$; then the reflected and refracted rays are at $90^\circ$.`,
        ],
      },
      {
        h: "Systems",
        p: [
          "Two lenses apart: the image from the first is the object for the second. If it falls behind the second lens, that object distance is positive.",
          r`In contact: $P=P_1+P_2$. Silvered lens: $P=2P_L+P_M$; it works as a mirror.`,
          r`Displacement method with object–screen distance $D>4f$: two positions, $f=\frac{D^2-d^2}{4D}$, object size $=\sqrt{I_1I_2}$.`,
          r`Resolving limit of a telescope: $\theta=\frac{1.22\lambda}{a}$.`,
        ],
      },
    ],
    spot: [
      ["ray given as a vector", r`$\sin\theta=\dfrac{\text{part along the surface}}{\text{length of the vector}}$ on both sides, then Snell.`],
      ["many flat layers", "jump straight from the first medium to the last."],
      ["“both prisms at minimum deviation”", r`write $\sin i=\mu\sin\frac A2$ for each, and join them through the shared angle.`],
      ["lens with one face silvered", "add powers: light crosses the lens twice."],
    ],
    traps: [
      "In a figure question, check exactly which two lines make the marked angle before using it.",
      r`For a curved surface seen from inside a sphere, $R$ is negative.`,
      r`$D<4f$: no sharp image anywhere, not “one image”.`,
    ],
    practice: [
      {
        id: "opt-1", level: "main", kind: "num",
        q: r`An object is $30$ cm in front of a convex lens of focal length $20$ cm. A concave lens of focal length $10$ cm stands $52$ cm behind the convex lens. Find the size of the total magnification.`,
        key: [10, 10],
        sol: r`1. First lens: $\frac1v=\frac1{20}-\frac1{30}=\frac1{60}$, so $v=60$ cm and $m_1=\frac{60}{-30}=-2$.
2. This image is $8$ cm behind the second lens, so $u_2=+8$ cm.
3. Second lens: $\frac1v=-\frac1{10}+\frac18=\frac1{40}$, so $v=40$ cm and $m_2=\frac{40}8=5$.
4. $|m|=2\times5=10$.`,
      },
      {
        id: "opt-2", level: "main", kind: "one",
        q: r`A glass sphere ($\mu=1.5$) of radius $6$ cm has a tiny air bubble $2$ cm from its centre. It is viewed along the diameter through the bubble, from the **farther** side. How far inside that surface does the bubble appear?`,
        options: ["$5.3$ cm", "$8.0$ cm", "$9.6$ cm", "$12$ cm"], key: "C",
        sol: r`1. From the farther side the bubble is $6+2=8$ cm deep: $u=-8$ cm, $R=-6$ cm.
2. $\frac1v=\frac{1.5}{-8}+\frac{1-1.5}{-6}=-0.1875+0.0833=-0.1042$.
3. $v=-9.6$ cm: it appears $9.6$ cm inside.
**Trap:** real depth ÷ $\mu$ ($5.3$ cm) is only for a flat surface.`,
      },
      {
        id: "opt-3", level: "advanced", kind: "multi",
        q: r`An object and a screen are fixed $100$ cm apart. A convex lens between them gives a sharp image at two positions that are $20$ cm apart. Which statements are true?`,
        options: [r`The focal length is $24$ cm`, r`The larger image is $1.5$ times the smaller one`, r`A lens of focal length $26$ cm would also give two sharp positions`, r`The object's height is the geometric mean of the two image heights`], key: "A,D",
        sol: r`1. $f=\frac{D^2-d^2}{4D}=\frac{10000-400}{400}=24$ cm. **A** is true.
2. The positions have $u=40,v=60$ and $u=60,v=40$. Magnifications are $1.5$ and $\frac23$, so the ratio is $2.25$. **B** is false.
3. Two positions need $D>4f=104$ cm. **C** is false.
4. $1.5\times\frac23=1$, so $\sqrt{I_1I_2}=O$. **D** is true.`,
      },
      {
        id: "opt-4", level: "advanced", kind: "num",
        q: r`A straight fibre has a core of index $1.5$ and a cladding of index $\sqrt2$. Its flat end is under water of index $\frac43$. Find the greatest value of $\sin i$ for which light entering the end face stays inside the core.`,
        key: [0.37, 0.38],
        sol: r`1. At the wall, the critical angle has $\sin C=\frac{\sqrt2}{1.5}$.
2. At the end face the refracted angle is $r=90^\circ-C$, so $\sin r=\cos C$.
3. $\frac43\sin i=1.5\cos C=\sqrt{1.5^2-2}=0.5$.
4. $\sin i=0.375$.`,
      },
    ],
  },
  {
    chapterId: "phy11-ch06",
    asks: "Main asks moments of inertia, rolling, and the path of the centre of mass. Advanced asks collisions with a hinged body and sliding that turns into rolling, where you must choose the right conserved quantity.",
    ideas: [
      {
        h: "Choose what is conserved",
        p: [
          "**Free body, short blow:** momentum and angular momentum are conserved.",
          "**Hinged body, short blow:** the hinge also pushes, so momentum is not conserved. Use angular momentum about the hinge.",
          "**Sliding on a rough floor:** friction acts along the floor, so angular momentum about any point on that line of contact is conserved.",
          "After the blow, use energy. During the blow, never use energy unless it is elastic.",
        ],
      },
      {
        h: "Moments of inertia",
        p: [
          r`Ring $MR^2$, disc $\frac12MR^2$, solid sphere $\frac25MR^2$, hollow sphere $\frac23MR^2$, rod $\frac1{12}ML^2$ (centre), $\frac13ML^2$ (end).`,
          r`Parallel axes: $I=I_{cm}+Md^2$. It must start from the centre of mass.`,
          r`Hole in a body: subtract the moment of the missing piece, both about the same axis.`,
        ],
      },
      {
        h: "Rolling",
        p: [
          r`Without slipping: $v=\omega R$. Energy $=\frac12Mv^2\left(1+\frac{k^2}{R^2}\right)$.`,
          r`Down a slope: $a=\frac{g\sin\theta}{1+k^2/R^2}$. The least friction is $\mu=\frac{\tan\theta}{1+R^2/k^2}$.`,
          r`Angular momentum about a ground point: $L=Mv_{cm}R+I_{cm}\omega$ (same sense).`,
          r`On a **smooth** surface the spin cannot change, so that part of the energy stays as rotation.`,
        ],
      },
    ],
    spot: [
      ["a bullet hits a hinged rod or disc", r`$L$ about the hinge before $=$ after, then energy for the swing.`],
      ["“starts to roll after time t”", r`write $v(t)$ and $\omega(t)R$, then make them equal.`],
      ["path of the centre of mass", r`find $\vec v_{cm}$ and $\vec a_{cm}$: parallel gives a straight line, otherwise a parabola.`],
      ["one rough side, one smooth side", "only the translational energy turns into height on the smooth side."],
    ],
    traps: [
      r`Friction on a rolling body does no work when there is no slipping, but it does exist.`,
      r`Check the sense of spin: $+$ or $-$ in $Mv R\pm I\omega$ changes the answer.`,
      "The maximum height of a hinged body cannot be more than the full circle allows. Check it.",
    ],
    practice: [
      {
        id: "rot-1", level: "main", kind: "num",
        q: r`A solid sphere starts from rest and rolls without slipping down a rough track from a height of $7$ m. It then goes up a perfectly smooth track. Find the greatest height (in m) it reaches there. ($g=10\ \mathrm{m/s^2}$)`,
        key: [5, 5],
        sol: r`1. At the bottom: $Mgh=\frac12Mv^2\left(1+\frac25\right)$, so $v^2=\frac{10gh}7=100$.
2. The smooth track cannot change the spin, so only $\frac12Mv^2$ turns into height.
3. $h'=\frac{v^2}{2g}=5$ m.`,
      },
      {
        id: "rot-2", level: "main", kind: "one",
        q: r`A uniform rod of mass $3m$ and length $L$ hangs from a hinge at its top end. A bullet of mass $m$ moving horizontally hits the lowest point and sticks. The least speed of the bullet for the rod to complete a full circle is`,
        options: [r`$\sqrt{5gL}$`, r`$\sqrt{10gL}$`, r`$2\sqrt{5gL}$`, r`$4\sqrt{5gL}$`], key: "C",
        sol: r`1. $I=\frac13(3m)L^2+mL^2=2mL^2$.
2. About the hinge: $mvL=2mL^2\omega$, so $\omega=\frac v{2L}$.
3. To reach the top the centre of the rod rises $L$ and the bullet rises $2L$: $\frac12I\omega^2=3mgL+2mgL=5mgL$.
4. $\frac{mv^2}4=5mgL$, so $v=\sqrt{20gL}=2\sqrt{5gL}$.`,
      },
      {
        id: "rot-3", level: "advanced", kind: "multi",
        q: r`A uniform disc standing on its edge is thrown along a rough floor with speed $v_0$ and no spin. The friction coefficient is $\mu$. Which statements are true from the throw until pure rolling starts?`,
        options: [r`The speed when rolling starts is $\frac{v_0}2$`, r`The disc travels $\frac{5v_0^2}{18\mu g}$`, r`One third of the starting kinetic energy is lost`, r`The angular momentum about any point of the floor on its path stays constant`], key: "B,C,D",
        sol: r`1. About a floor point: $Mv_0R=MvR+\frac12MR^2\frac vR$, so $v=\frac23v_0$. **A** is false and **D** is true.
2. Distance: $v_0^2-\frac49v_0^2=2\mu gs$, so $s=\frac{5v_0^2}{18\mu g}$. **B** is true.
3. Final energy $=\frac34Mv^2=\frac13Mv_0^2$. Start: $\frac12Mv_0^2$. Lost: $\frac16Mv_0^2$, one third of the start. **C** is true.`,
      },
      {
        id: "rot-4", level: "advanced", kind: "num",
        q: r`From a uniform disc of radius $R$, a circle of radius $\frac R2$ is cut out so that it touches the centre and the edge. The piece left has mass $m$. Its moment of inertia about the axis through the centre of the original disc, at right angles to its plane, is $\beta mR^2$. Find $\beta$ to two decimal places.`,
        key: [0.54, 0.55],
        sol: r`1. Let the full disc have mass $M$. The hole has mass $\frac M4$, so $m=\frac{3M}4$.
2. Hole about the centre: $\frac12\cdot\frac M4\cdot\frac{R^2}4+\frac M4\cdot\frac{R^2}4=\frac{3}{32}MR^2$.
3. Left: $\left(\frac12-\frac3{32}\right)MR^2=\frac{13}{32}MR^2$.
4. With $M=\frac43m$: $\beta=\frac{13}{24}\approx0.54$.`,
      },
    ],
  },
  {
    chapterId: "phy12-ch04",
    asks: "Main asks the helix, torque on a loop and fields of simple wires, often in vectors. Advanced switches electric, magnetic and gravity forces on and off, or spins a charged body.",
    ideas: [
      {
        h: "A charge in fields",
        p: [
          r`$\vec F=q(\vec E+\vec v\times\vec B)$. The magnetic part never changes the speed.`,
          r`Split $\vec v$: the part along $\vec B$ stays; the part across makes a circle with $r=\frac{mv_\perp}{qB}$ and $T=\frac{2\pi m}{qB}$. Pitch $=v_\parallel T$.`,
          r`$T$ does not depend on speed.`,
          r`Crossed fields from rest: a cycloid with drift speed $\frac EB$ and greatest speed $\frac{2E}B$.`,
        ],
      },
      {
        h: "Fields to know",
        p: [
          r`Arc of angle $\theta$ at its centre: $\frac{\mu_0I\theta}{4\pi R}$. Full loop: $\frac{\mu_0I}{2R}$.`,
          r`Finite straight wire: $\frac{\mu_0I}{4\pi d}(\sin\alpha+\sin\beta)$. Long wire: $\frac{\mu_0I}{2\pi d}$. On the line of the wire: $0$.`,
          r`Thick wire: grows as $r$ inside, falls as $\frac1r$ outside, greatest at the surface.`,
          r`Far on the axis of a dipole: $B=\frac{\mu_0}{4\pi}\frac{2M}{z^3}$.`,
        ],
      },
      {
        h: "Loops and spinning charge",
        p: [
          r`$\vec M=NI\vec A$, $\vec\tau=\vec M\times\vec B$, $U=-\vec M\cdot\vec B$.`,
          r`A spinning charged body: each ring carries $dI=\frac{\omega\,dq}{2\pi}$, so $M=\frac\omega2\int r^2\,dq$.`,
          r`If mass and charge are spread the same way, $\frac ML=\frac q{2m}$.`,
        ],
      },
    ],
    spot: [
      [r`velocity given in $\hat i,\hat k$ with $\vec B$ along $\hat k$`, "split at once: circle in one plane, steady motion along the field."],
      ["a field that is switched on later", "find the velocity at that moment, then start a new problem."],
      ["rotating cone, disc or ring with charge", r`use $\frac\omega2\int r^2dq$, then the dipole field.`],
      ["a charge crosses a strip of width d", r`$\sin\theta=\frac dr$ gives the turn.`],
    ],
    traps: [
      r`Gravity still acts if the question gives it. It is along or across $\vec B$; check which.`,
      r`$\vec M\times\vec B$, not $\vec B\times\vec M$. Reversing it flips the sign.`,
      "For joined arcs, decide the direction of each part before adding.",
    ],
    practice: [
      {
        id: "mag-1", level: "main", kind: "num",
        q: r`Particles with $\frac qm=10^8$ C/kg and speed $2\times10^5$ m/s enter a strip of width $2$ cm at right angles to its edge. The field in the strip is $0.05$ T, at right angles to the motion. By how many degrees are they turned when they leave?`,
        key: [30, 30],
        sol: r`1. $r=\frac{v}{(q/m)B}=\frac{2\times10^5}{5\times10^6}=0.04$ m.
2. $\sin\theta=\frac dr=\frac{2}{4}$, so $\theta=30^\circ$.`,
      },
      {
        id: "mag-2", level: "main", kind: "one",
        q: r`A closed loop has two semicircles of radii $R$ and $2R$ with the same centre, on the **same side**, joined by two straight pieces along the diameter. It carries current $I$. The field at the centre is`,
        options: [r`$\frac{\mu_0I}{8R}$`, r`$\frac{\mu_0I}{4R}$`, r`$\frac{3\mu_0I}{8R}$`, r`$\frac{\mu_0I}{16R}$`], key: "A",
        sol: r`1. The straight pieces point at the centre, so they give nothing.
2. The semicircles give $\frac{\mu_0I}{4R}$ and $\frac{\mu_0I}{8R}$. On the same side the current runs in opposite senses, so they oppose.
3. $B=\frac{\mu_0I}{4R}-\frac{\mu_0I}{8R}=\frac{\mu_0I}{8R}$.
**Trap:** on opposite sides they would add to $\frac{3\mu_0I}{8R}$.`,
      },
      {
        id: "mag-3", level: "advanced", kind: "multi",
        q: r`A long straight wire of radius $R$ carries current $I$ spread evenly over its cross-section. Which statements are true?`,
        options: [r`The field at $\frac R2$ from the axis equals the field at $2R$`, "The field is greatest at the surface", r`Outside the wire the field falls as $\frac1{r^2}$`, r`$\oint\vec B\cdot d\vec l$ on a circle of radius $\frac R2$ around the axis is $\frac{\mu_0I}4$`], key: "A,B,D",
        sol: r`1. Inside $B=\frac{\mu_0Ir}{2\pi R^2}$; outside $B=\frac{\mu_0I}{2\pi r}$. So **B** is true and **C** is false.
2. At $\frac R2$: $\frac{\mu_0I}{4\pi R}$. At $2R$: $\frac{\mu_0I}{4\pi R}$. **A** is true.
3. The circle of radius $\frac R2$ holds a quarter of the area, so a quarter of the current. **D** is true.`,
      },
      {
        id: "mag-4", level: "advanced", kind: "num",
        q: r`A charged particle is released from rest where $E=600$ V/m and $B=0.3$ T are at right angles. Ignore gravity. Find its greatest speed in km/s.`,
        key: [4, 4],
        sol: r`1. In a frame moving at $\frac EB=2000$ m/s the electric force vanishes, and the particle goes round a circle at $2000$ m/s.
2. In the ground frame the two speeds add at the top of the path: $2\times2000=4000$ m/s $=4$ km/s.`,
      },
    ],
  },
];
