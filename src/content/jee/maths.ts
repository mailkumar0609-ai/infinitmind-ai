import { r, type JeeNote } from "./types";

export const MATHS: JeeNote[] = [
  {
    chapterId: "mat11-ch10",
    asks: "Circles, parabola, ellipse and hyperbola are often joined in one question: the foci of one curve are used to build another. Main wants a clean number; Advanced wants several true statements about tangents and chords.",
    ideas: [
      {
        h: "Write points with one parameter",
        p: [
          r`Parabola $y^2=4ax$: point $(at^2,2at)$, tangent $ty=x+at^2$, slope $\tfrac1t$.`,
          r`Ellipse $\frac{x^2}{a^2}+\frac{y^2}{b^2}=1$: point $(a\cos\theta,b\sin\theta)$, tangent $\frac{x\cos\theta}{a}+\frac{y\sin\theta}{b}=1$.`,
          r`Hyperbola $\frac{x^2}{a^2}-\frac{y^2}{b^2}=1$: point $(a\sec\theta,b\tan\theta)$, asymptotes $y=\pm\frac ba x$.`,
          r`A line $y=mx+c$ is a tangent when $c=\frac am$ (parabola), $c^2=a^2m^2+b^2$ (ellipse), $c^2=a^2m^2-b^2$ (hyperbola).`,
        ],
      },
      {
        h: "Focus facts that save two minutes",
        p: [
          r`Distance from focus: $x+a$ on $y^2=4ax$; $a\pm ex$ on the ellipse.`,
          r`Ellipse: $PF_1+PF_2=2a$. Hyperbola: $|PF_1-PF_2|=2a$. With $\angle F_1PF_2=\phi$, the area of $PF_1F_2$ is $b^2\tan\frac\phi2$ (ellipse) and $b^2\cot\frac\phi2$ (hyperbola).`,
          r`Focal chord of a parabola: $t_1t_2=-1$, length $a\left(t+\frac1t\right)^2$. The circle on it as diameter touches the directrix, and the tangents at its ends meet at $90^\circ$ on the directrix.`,
          r`Eccentricity: $b^2=a^2(1-e^2)$ for the ellipse, $b^2=a^2(e^2-1)$ for the hyperbola.`,
        ],
      },
      {
        h: "Chords: three short forms",
        p: [
          r`For any conic $S=0$: tangent or chord of contact is $T=0$; the chord with midpoint $(x_1,y_1)$ is $T=S_1$.`,
          r`**Right angle at the origin:** write the chord as $\frac{lx+my}{n}=1$ and multiply the lower-degree terms of the curve by it until every term has degree 2. The two lines are perpendicular when coefficient of $x^2$ + coefficient of $y^2$ $=0$.`,
        ],
      },
    ],
    spot: [
      ["“foci of H are the same as E”", r`find $c$ first. It is shared, then get $a$ and $b$ of the new curve from $e$.`],
      ["“perpendicular tangents”", r`parabola: they meet on the directrix. Ellipse: they meet on $x^2+y^2=a^2+b^2$.`],
      ["“chord subtends a right angle at the origin”", "make the equation homogeneous with the chord."],
      ["“least length between the axes”", r`put the tangent in terms of $\theta$, then minimise.`],
    ],
    traps: [
      r`The larger number is not always under $x^2$. Check which axis is the major axis before using $e$.`,
      r`$c^2=a^2m^2-b^2$ needs $|m|>\frac ba$. A hyperbola has no tangent with a smaller slope.`,
      "When two conics meet, a squared equation can give extra points. Put them back in both curves.",
    ],
    practice: [
      {
        id: "con-1", level: "main", kind: "num",
        q: r`A chord $PQ$ of the parabola $y^2=12x$ passes through its focus, and $P$ is $(12,12)$. The length of $PQ$ is $L$. The circle with $PQ$ as diameter touches the directrix at $(-3,k)$. Find $4L+2k$.`,
        key: [84, 84],
        sol: r`1. $4a=12$, so $a=3$. $P=(3t^2,6t)$ gives $t=2$.
2. Focal chord: the other end has $t'=-\frac12$, so $Q=\left(\frac34,-3\right)$.
3. $L=a\left(t+\frac1t\right)^2=3\times\frac{25}{4}=\frac{75}{4}$.
4. The circle touches the directrix level with its centre, so $k=\frac{12+(-3)}2=\frac92$.
5. $4L+2k=75+9=84$.`,
      },
      {
        id: "con-2", level: "main", kind: "one",
        q: r`A tangent to $\frac{x^2}{16}+\frac{y^2}{9}=1$ meets the positive axes at $A$ and $B$. When $AB$ is as short as possible, the area of triangle $OAB$ is`,
        options: ["$12$", r`$7\sqrt3$`, "$14$", r`$6\sqrt7$`], key: "B",
        sol: r`1. The tangent at $\theta$ cuts the axes at $\frac4{\cos\theta}$ and $\frac3{\sin\theta}$.
2. $AB^2=16\sec^2\theta+9\csc^2\theta=25+16\tan^2\theta+9\cot^2\theta$.
3. By AM–GM this is least when $16\tan^2\theta=9\cot^2\theta$, so $\tan^2\theta=\frac34$ and $AB=7$.
4. $\cos^2\theta=\frac47$ and $\sin^2\theta=\frac37$, so the intercepts are $2\sqrt7$ and $\sqrt{21}$.
5. Area $=\frac12\cdot2\sqrt7\cdot\sqrt{21}=7\sqrt3$.
**Trap:** $12$ is the least **area**, which happens at a different tangent.`,
      },
      {
        id: "con-3", level: "advanced", kind: "multi",
        q: r`The tangent at a point $P$ of $\frac{x^2}{9}-\frac{y^2}{16}=1$ meets the asymptotes at $Q$ and $R$. $O$ is the origin. Which statements are true for every $P$?`,
        options: [r`$P$ is the midpoint of $QR$`, r`The area of triangle $OQR$ is $12$`, r`$OQ\cdot OR=24$`, r`The product of the distances of $P$ from the two asymptotes is $\frac{144}{25}$`], key: "A,B,D",
        sol: r`1. Tangent at $(3\sec\theta,4\tan\theta)$: $\frac{x\sec\theta}3-\frac{y\tan\theta}4=1$.
2. With $y=\pm\frac43x$: $x_Q=3(\sec\theta+\tan\theta)$ and $x_R=3(\sec\theta-\tan\theta)$. Their average is $3\sec\theta$, so **A** is true.
3. $OQ=\frac53|x_Q|$ and $OR=\frac53|x_R|$, so $OQ\cdot OR=\frac{25}9\cdot9=25$. **C** is false.
4. The asymptotes meet at angle $2\alpha$ with $\tan\alpha=\frac43$, so $\sin2\alpha=\frac{24}{25}$. Area $=\frac12\cdot25\cdot\frac{24}{25}=12$. **B** is true.
5. Product of distances $=\frac{|16x^2-9y^2|}{25}=\frac{144}{25}$. **D** is true.`,
      },
      {
        id: "con-4", level: "advanced", kind: "num",
        q: r`$F_1,F_2$ are the foci of $\frac{x^2}{25}+\frac{y^2}{9}=1$. The circle with $F_1F_2$ as diameter meets the ellipse at $P$. For triangle $PF_1F_2$, find (inradius) ÷ (circumradius).`,
        key: [0.25, 0.25],
        sol: r`1. $c^2=25-9=16$, so $F_1F_2=8$. $F_1F_2$ is a diameter, so $\angle P=90^\circ$ and the circumradius is $4$.
2. Area $=b^2\tan45^\circ=9$.
3. Half the perimeter $=\frac{10+8}2=9$.
4. Inradius $=\frac{9}{9}=1$. The ratio is $\frac14=0.25$.`,
      },
    ],
  },
  {
    chapterId: "mat11-ch04",
    asks: "Main mixes roots with sequences, logarithms and the geometry of |z|. Advanced uses cube roots of unity with huge powers, and integer conditions on the coefficients.",
    ideas: [
      {
        h: "Read |z| as distance",
        p: [
          r`$|z-z_0|=r$ is a circle. $|z-z_1|=|z-z_2|$ is the perpendicular bisector. $|z-z_1|+|z-z_2|=2a$ is an ellipse when $2a>|z_1-z_2|$, a line segment when equal, and nothing when smaller.`,
          r`Greatest and least of $|z-p|$ on a circle with centre $c$: greatest $|c-p|+r$, least $\big||c-p|-r\big|$. If $p$ is inside the disc, the least value over the disc is $0$.`,
          r`Multiplying by $e^{i\theta}$ turns by $\theta$. That is how you get squares and equilateral triangles.`,
        ],
      },
      {
        h: "Roots of unity",
        p: [
          r`$\omega^3=1$ and $1+\omega+\omega^2=0$. Divide any large power by 3 and keep the remainder.`,
          r`$x^2+x+1=0$ has roots $\omega,\omega^2$; $x^2-x+1=0$ has roots $-\omega,-\omega^2$.`,
          r`The $n$ roots of $z^n=c$ sit on a circle of radius $|c|^{1/n}$, equally spaced. Their sum is $0$ for $n\ge2$.`,
        ],
      },
      {
        h: "Roots without solving",
        p: [
          r`If $\alpha,\beta$ are roots of $x^2-sx+p=0$ and $S_n=\alpha^n+\beta^n$, then $S_{n}=s\,S_{n-1}-p\,S_{n-2}$ with $S_0=2,\ S_1=s$.`,
          r`**Where the roots lie** (for $a>0$): both less than $k$ needs three things: $D\ge0$, vertex $<k$, $f(k)>0$. The number $k$ lies between the roots when $f(k)<0$; that alone is enough.`,
          r`Common root: subtract the equations to remove $x^2$, then put the root back.`,
        ],
      },
    ],
    spot: [
      [r`$(\alpha+1)^{2026}$ with $\alpha^2+\alpha+1=0$`, r`replace $\alpha+1$ by $-\alpha^2$, then reduce the power by 3.`],
      ["a sum of two distances with a circle", "draw it: count the meeting points of a circle and an ellipse or segment."],
      ["“integer roots”", "use sum and product, then factor the discriminant as a difference of squares."],
      ["log with x in the base", r`let $t$ be one logarithm; the other is $\frac1t$.`],
    ],
    traps: [
      r`A log base must be positive and not $1$. Check every root at the end.`,
      r`$\sqrt{z^2}$ and $|z|^2=z\bar z$ are different things. $z^2=|z|^2$ only for real $z$.`,
      r`Checking only $D\ge0$ for “both roots positive”. You also need sum $>0$ and product $>0$.`,
    ],
    practice: [
      {
        id: "cpx-1", level: "main", kind: "num",
        q: r`If $\alpha,\beta$ are the roots of $x^2-3x+1=0$, find $\alpha^5+\beta^5+\frac1{\alpha^3}+\frac1{\beta^3}$.`,
        key: [141, 141],
        sol: r`1. $S_n=3S_{n-1}-S_{n-2}$ with $S_0=2$, $S_1=3$.
2. $S_2=7,\ S_3=18,\ S_4=47,\ S_5=123$.
3. $\alpha\beta=1$, so $\frac1{\alpha^3}+\frac1{\beta^3}=\beta^3+\alpha^3=18$.
4. Total $=123+18=141$.`,
      },
      {
        id: "cpx-2", level: "main", kind: "one",
        q: r`$z$ is any complex number with $|z-3-4i|\le2$. If $m$ is the least value of $|z|$ and $M$ is the greatest value of $|z+3-4i|$, then $m+M$ is`,
        options: ["$9$", "$10$", "$11$", "$13$"], key: "C",
        sol: r`1. The disc has centre $(3,4)$ and radius $2$.
2. $m=5-2=3$.
3. $|z+3-4i|$ is the distance from $(-3,4)$. The centre is $6$ away, so $M=6+2=8$.
4. $m+M=11$.`,
      },
      {
        id: "cpx-3", level: "advanced", kind: "multi",
        q: r`Let $z_1,z_2,z_3$ be the roots of $z^3=8i$. Which statements are true?`,
        options: [r`$z_1z_2z_3=-8i$`, r`One of the roots is $-2i$`, r`The triangle formed by the roots has area $3\sqrt3$`, r`$z_1^2+z_2^2+z_3^2=0$`], key: "B,C,D",
        sol: r`1. $z^3-8i=0$ has product of roots $8i$, so **A** is false.
2. $(-2i)^3=-8i^3=8i$. **B** is true.
3. The roots lie on a circle of radius $2$ and form an equilateral triangle: area $=\frac{3\sqrt3}4\cdot2^2=3\sqrt3$. **C** is true.
4. Sum of roots $=0$ and sum of products in pairs $=0$, so the sum of squares is $0$. **D** is true.`,
      },
      {
        id: "cpx-4", level: "advanced", kind: "num",
        q: r`For how many integers $a$ are both roots of $x^2-ax+a+3=0$ real, positive and less than $7$?`,
        key: [3, 3],
        sol: r`1. $D\ge0$: $a^2-4a-12\ge0$, so $a\le-2$ or $a\ge6$.
2. Positive roots: sum $a>0$ and product $a+3>0$. So $a\ge6$.
3. Less than 7: vertex $\frac a2<7$, and $f(7)=52-6a>0$, so $a<8.67$.
4. $a=6,7,8$: three values.`,
      },
    ],
  },
  {
    chapterId: "mat12-ch07",
    asks: "Definite integrals dominate. The integral looks long, but one property or one substitution finishes it. Direct integration is almost never the intended way.",
    ideas: [
      {
        h: "The four properties to try first",
        p: [
          r`**Reflection:** $\int_a^bf(x)\,dx=\int_a^bf(a+b-x)\,dx$. Add the two forms and simplify.`,
          r`**Even and odd:** on $[-a,a]$ an odd function gives $0$; an even one gives $2\int_0^a$. Also $\int_{-a}^a\frac{g(x)}{1+c^x}dx=\int_0^ag(x)\,dx$ when $g$ is even.`,
          r`**Half range:** if $f(2a-x)=f(x)$ then $\int_0^{2a}f=2\int_0^af$.`,
          r`**Period $T$:** $\int_0^{nT}f=n\int_0^Tf$.`,
        ],
      },
      {
        h: "Substitutions worth knowing",
        p: [
          r`$\sqrt{x^3+1}$ with $\sqrt x$ on top: put $u=x^{3/2}$.`,
          r`$\frac{x^2\pm1}{x^4+kx^2+1}$: divide by $x^2$ and put $u=x\mp\frac1x$.`,
          r`$\frac{1}{a+b\sin^2x+c\cos^2x}$: divide by $\cos^2x$ and put $u=\tan x$.`,
          r`Products such as $\cot A\cot B$ with $A-B$ constant: use $\cot(A-B)$ to turn the product into a difference.`,
          r`By parts: $\int e^x(f+f')\,dx=e^xf+C$.`,
        ],
      },
      {
        h: "Integrals hidden in other shapes",
        p: [
          r`Leibniz: $\frac{d}{dx}\int_{u(x)}^{v(x)}f(t)\,dt=f(v)v'-f(u)u'$.`,
          r`Limit of a sum: $\lim\frac1n\sum f\!\left(\frac kn\right)=\int_0^1f(x)\,dx$. First take out $\frac1n$.`,
          r`Reduction: for $I_n=\int_0^{\pi/4}\tan^nx\,dx$, $I_n+I_{n+2}=\frac1{n+1}$.`,
        ],
      },
    ],
    spot: [
      [r`$x$ multiplied by a function of $\sin x$ on $[0,\pi]$`, r`reflection removes the $x$ and leaves $\frac\pi2$.`],
      [r`$1+c^x$ below, with limits $-a$ to $a$`, "the denominator disappears."],
      ["modulus or greatest integer", "split at every point where the inside changes sign or reaches an integer."],
      [r`limit of a long sum with $n$`, "make it a definite integral."],
    ],
    traps: [
      "Change the limits when you substitute, or change back to x. Never mix.",
      r`$\int\frac{dx}x=\ln|x|$. The modulus matters when the limits are negative.`,
      r`$\sqrt{\cos^2x}=|\cos x|$, not $\cos x$.`,
    ],
    practice: [
      {
        id: "int-1", level: "main", kind: "one",
        q: r`$\displaystyle\int_0^{\pi}\frac{x\sin x}{3+\cos^2x}\,dx$ is equal to`,
        options: [r`$\frac{\pi^2}{6\sqrt3}$`, r`$\frac{\pi^2}{3\sqrt3}$`, r`$\frac{\pi^2}{12}$`, r`$\frac{\pi^2}{4}$`], key: "A",
        sol: r`1. Replace $x$ by $\pi-x$ and add: $2I=\pi\int_0^\pi\frac{\sin x}{3+\cos^2x}dx$.
2. Put $u=\cos x$: $\int_{-1}^1\frac{du}{3+u^2}=\frac2{\sqrt3}\tan^{-1}\frac1{\sqrt3}=\frac{\pi}{3\sqrt3}$.
3. $I=\frac\pi2\cdot\frac\pi{3\sqrt3}=\frac{\pi^2}{6\sqrt3}$.`,
      },
      {
        id: "int-2", level: "main", kind: "num",
        q: r`Find $\displaystyle\int_{-2}^{2}\frac{|x^2-1|}{1+5^x}\,dx$.`,
        key: [2, 2],
        sol: r`1. $|x^2-1|$ is even, so the integral equals $\int_0^2|x^2-1|\,dx$.
2. $\int_0^1(1-x^2)dx=\frac23$ and $\int_1^2(x^2-1)dx=\frac43$.
3. The sum is $2$.`,
      },
      {
        id: "int-3", level: "advanced", kind: "multi",
        q: r`Let $I_n=\displaystyle\int_0^{\pi/4}\tan^nx\,dx$ for $n=1,2,3,\dots$ Which statements are true?`,
        options: [r`$I_{10}>\frac1{18}$`, r`$I_4+I_6=\frac15$`, r`$I_{n+1}<I_n$ for every $n$`, r`$I_{10}>\frac1{22}$`], key: "B,C,D",
        sol: r`1. $I_n+I_{n+2}=\int_0^{\pi/4}\tan^nx\sec^2x\,dx=\frac1{n+1}$. With $n=4$, **B** is true.
2. $0<\tan x<1$ inside the range, so higher powers are smaller. **C** is true.
3. $I_8+I_{10}=\frac19$ and $I_8>I_{10}$, so $I_{10}<\frac1{18}$. **A** is false.
4. $I_{10}+I_{12}=\frac1{11}$ and $I_{10}>I_{12}$, so $I_{10}>\frac1{22}$. **D** is true.`,
      },
      {
        id: "int-4", level: "advanced", kind: "num",
        q: r`Find $\displaystyle\lim_{n\to\infty}\sum_{k=1}^{n}\frac{n}{n^2+3k^2}$ to two decimal places.`,
        key: [0.6, 0.61],
        sol: r`1. Take out $\frac1n$: $\frac1n\sum\frac1{1+3(k/n)^2}$.
2. The limit is $\int_0^1\frac{dx}{1+3x^2}=\frac1{\sqrt3}\tan^{-1}\sqrt3$.
3. $=\frac{\pi}{3\sqrt3}\approx0.60$.`,
      },
    ],
  },
];
