import { note, num, one, r, type JeeNote } from "./types";

export const MATHS2: JeeNote[] = [
  note("mat11-ch01", "Counting subsets and pairs of sets, and two- or three-set counts with a condition.",
    [["Count by asking each element", r`A set of $n$ elements has $2^n$ subsets. Each element answers one question: in or out.`, r`Pairs $(A,B)$ of subsets: each element has 4 choices (none, only $A$, only $B$, both). $A\cap B=\varnothing$ leaves 3, so $3^n$ pairs. $A\subseteq B$ also gives $3^n$.`],
      ["Inclusion and exclusion", r`$|A\cup B|=|A|+|B|-|A\cap B|$`, r`$|A\cup B\cup C|=\sum|A|-\sum|A\cap B|+|A\cap B\cap C|$. Exactly two: $\sum|A\cap B|-3|A\cap B\cap C|$.`]],
    [["“at least one”", "count all, then take away “none”."], ["a condition on a pair of sets", "find how many choices each element keeps."], ["least or greatest value of an overlap", r`use $|A\cup B|\le$ total and $|A\cap B|\le$ the smaller set.`]],
    [r`$\varnothing$ is a subset of every set, but it is an element only if it is listed.`, "Ordered pairs (A, B) and unordered pairs are different counts."],
    [num("set-1", "main", r`How many non-empty subsets of $\{1,2,\dots,8\}$ have an even product of elements?`, 240, r`1. All subsets: $2^8=256$.
2. The product is odd when only odd numbers are used: $2^4=16$ subsets (the empty one included).
3. $256-16=240$.`),
      num("set-2", "advanced", r`$S$ has 5 elements. Find the number of ordered pairs $(A,B)$ of subsets of $S$ with $A\cap B=\varnothing$ and $A\cup B\ne S$.`, 211, r`1. Disjoint pairs: each element is in $A$, in $B$ or in neither: $3^5=243$.
2. Of these, $A\cup B=S$ when no element is in neither: $2^5=32$.
3. $243-32=211$.`)]),
  note("mat11-ch02", "Domain and range with roots, logs and the greatest integer function. Often the first step of a longer question.",
    [["Domain", r`$\sqrt{g}$ needs $g\ge0$; $\frac1g$ needs $g\ne0$; $\log_bg$ needs $g>0,\ b>0,\ b\ne1$; $\sin^{-1}g$ needs $|g|\le1$. Take the common part.`],
      ["Range", r`For $y=\frac{\text{quadratic}}{\text{quadratic}}$: cross-multiply and use $D\ge0$ in $x$.`, r`$a\sin x+b\cos x$ lies in $[-\sqrt{a^2+b^2},\sqrt{a^2+b^2}]$.`, r`$[x]\le x<[x]+1$, and the fractional part is in $[0,1)$.`],
      ["Functional equations", r`$f(x+y)=f(x)+f(y)$ gives $f(n)=nf(1)$; $f(x+y)=f(x)f(y)$ gives $f(n)=f(1)^n$.`]],
    [["“number of integers in the domain”", "solve each condition, then list the integers."], [r`$f(x)+f(1-x)$ constant`, "pair the terms of the sum."], ["range of a fraction", r`set it equal to $y$ and use $D\ge0$.`]],
    [r`Squaring or multiplying by an unknown sign changes an inequality. Bring everything to one side.`, r`When $y$ makes the $x^2$ term vanish, check that value on its own.`],
    [num("fun-1", "main", r`How many integers are in the domain of $f(x)=\dfrac{\sqrt{6+x-x^2}}{\ln(x+2)}$?`, 4, r`1. $6+x-x^2\ge0$ gives $-2\le x\le3$.
2. $x+2>0$ gives $x>-2$, and $\ln(x+2)\ne0$ gives $x\ne-1$.
3. The integers are $0,1,2,3$: four.`),
      num("fun-2", "advanced", r`The range of $f(x)=\dfrac{x}{x^2+x+1}$ is $[a,b]$. Find $b-a$ to two decimal places.`, [1.33, 1.34], r`1. $yx^2+(y-1)x+y=0$.
2. $D\ge0$: $(y-1)^2-4y^2\ge0$, so $3y^2+2y-1\le0$.
3. $-1\le y\le\frac13$, so $b-a=\frac43\approx1.33$.`)]),
  note("mat11-ch03", "Number of solutions in an interval, maximum values, and products or sums of trigonometric terms.",
    [["Identities that do most of the work", r`$\sin C+\sin D=2\sin\frac{C+D}2\cos\frac{C-D}2$ and its three partners.`, r`$\cos2x=1-2\sin^2x=2\cos^2x-1$; $\sin3x=3\sin x-4\sin^3x$; $\cos3x=4\cos^3x-3\cos x$.`, r`$\cos\theta\cos2\theta\cos4\theta\cdots\cos2^{n-1}\theta=\frac{\sin2^n\theta}{2^n\sin\theta}$.`],
      ["Equations", r`$\sin x=\sin\alpha$: $x=n\pi+(-1)^n\alpha$. $\cos x=\cos\alpha$: $x=2n\pi\pm\alpha$. $\tan x=\tan\alpha$: $x=n\pi+\alpha$.`, "Turn everything into one function, factor, then count solutions on the circle."],
      ["Triangles", r`$\frac a{\sin A}=2R$; $\cos A=\frac{b^2+c^2-a^2}{2bc}$; area $=\frac12bc\sin A=rs=\frac{abc}{4R}$.`]],
    [["“number of solutions in $[0,k\\pi]$”", "count in one turn, then handle the extra part by hand."], ["angles in a doubling pattern", r`multiply and divide by $\sin\theta$.`], [r`greatest value of $a\sin x+b\cos x$`, r`$\sqrt{a^2+b^2}$; first expand shifted angles.`]],
    [r`Never cancel $\sin x$ or $\cos x$ from both sides; you lose solutions. Factor.`, "After squaring, test each root in the first equation."],
    [num("tri-1", "main", r`Find the number of solutions of $\cos2x=\sin x$ in $[0,3\pi]$.`, 5, r`1. $1-2s^2=s$ with $s=\sin x$: $(2s-1)(s+1)=0$.
2. $s=\frac12$: $\frac\pi6,\frac{5\pi}6,\frac{13\pi}6,\frac{17\pi}6$ (four). $s=-1$: $\frac{3\pi}2$ (one).
3. Total 5.`),
      num("tri-2", "advanced", r`The greatest value of $5\sin\theta+3\cos\left(\theta-\frac\pi3\right)$ is $M$, and $M^2=a+b\sqrt3$ with integers $a,b$. Find $a+b$.`, 49, r`1. $3\cos(\theta-\frac\pi3)=\frac32\cos\theta+\frac{3\sqrt3}2\sin\theta$.
2. $M^2=\left(5+\frac{3\sqrt3}2\right)^2+\frac94=25+15\sqrt3+\frac{27}4+\frac94$.
3. $M^2=34+15\sqrt3$, so $a+b=49$.`)]),
  note("mat11-ch06", "Numbers with digit conditions, words, committees and distribution into groups. Nearly one in every paper.",
    [["Order of work", "Fill the most restricted place first. Split into cases only when a choice changes the later counts.", r`Arrangements with repeats: $\frac{n!}{p!\,q!}$. Circle: $(n-1)!$.`, r`Together: tie them as one. Not together: place the others, then use the gaps.`],
      ["Distribution", r`Same objects, different boxes: $\binom{n+k-1}{k-1}$; each box at least one: $\binom{n-1}{k-1}$.`, r`Different objects, different boxes, none empty: $\sum(-1)^i\binom ki(k-i)^n$.`, r`Equal groups without names: divide by (number of groups)!.`],
      ["Derangements", r`$D_n=n!\left(1-\frac1{1!}+\frac1{2!}-\cdots\right)$: $D_3=2,\ D_4=9,\ D_5=44$.`]],
    [["divisible by 3", "pick the digit sets by their sum, then arrange."], ["rank of a word", "count the words that start with each earlier letter."], ["more in box 1 than in box 2", "use symmetry: (all − equal) ÷ 2."]],
    ["Zero cannot be the first digit.", "Choosing two groups of the same size counts each split twice."],
    [num("pnc-1", "main", r`How many 4-digit numbers divisible by 3 can be made from the digits $0,1,2,3,4,5$ without repeating a digit?`, 96, r`1. All six digits add to 15, so leave out two digits whose sum is a multiple of 3: $(0,3),(1,2),(1,5),(2,4),(4,5)$.
2. Without 0 and 3: $\{1,2,4,5\}$ gives $4!=24$.
3. The other four sets contain 0: $4!-3!=18$ each, so $72$.
4. Total $96$.`),
      num("pnc-2", "advanced", r`Five different balls go into three different boxes so that no box is empty. In how many ways does box 1 have more balls than box 2?`, 50, r`1. No box empty: $3^5-3\cdot2^5+3=150$.
2. Boxes 1 and 2 equal: sizes $(1,1,3)$ give $\frac{5!}{3!}=20$; $(2,2,1)$ give $\frac{5!}{2!2!}=30$. Total $50$.
3. By symmetry: $\frac{150-50}2=50$.`)]),
  note("mat11-ch07", "A chosen term or coefficient, sums of binomial coefficients, and remainders of large powers.",
    [["Terms", r`$T_{r+1}=\binom nra^{n-r}b^r$. Write the power of $x$ and set it to what you need.`, r`Greatest term: compare $\frac{T_{r+1}}{T_r}=\frac{n-r+1}r\cdot\frac ba$ with 1.`],
      ["Sums", r`$\sum\binom nr=2^n$; even places $=$ odd places $=2^{n-1}$; $\sum r\binom nr=n2^{n-1}$; $\sum\binom nr^2=\binom{2n}n$.`, r`$\binom nr+\binom n{r-1}=\binom{n+1}r$.`, "For sums with r in front, differentiate; with r+1 below, integrate."],
      ["Remainders", r`Write the base as (multiple of the divisor) $\pm1$ and keep the last terms.`]],
    [["“term independent of x”", "power of x = 0."], ["sum of coefficients", r`put $x=1$.`], [r`$7^{2027}$ divided by 25`, r`find a power that gives $\pm1$.`]],
    [r`The $r$ in $T_{r+1}$ is one less than the place of the term.`, "A negative remainder must be changed to a positive one."],
    [num("bin-1", "main", r`Find the term independent of $x$ in $\left(2x^2-\frac1x\right)^{12}$.`, 7920, r`1. $T_{r+1}=\binom{12}r2^{12-r}(-1)^rx^{24-3r}$.
2. $24-3r=0$ gives $r=8$.
3. $\binom{12}8\cdot2^4=495\times16=7920$.`),
      num("bin-2", "advanced", r`Find the remainder when $7^{2027}$ is divided by $25$.`, 18, r`1. $7^2=49\equiv-1$, so $7^4\equiv1\pmod{25}$.
2. $2027=4\times506+3$.
3. $7^3=343=13\times25+18$. The remainder is $18$.`)]),
  note("mat11-ch08", "AP, GP and their mixtures, and sums that collapse. One or two questions in most papers.",
    [["Basics used quickly", r`AP: $S_n=\frac n2(2a+(n-1)d)$ and $a_n=S_n-S_{n-1}$. GP: $S_\infty=\frac a{1-r}$ for $|r|<1$.`, r`$AM\ge GM\ge HM$, equal only when all numbers are equal. For two numbers $GM^2=AM\cdot HM$.`, r`Three numbers in AP: $a-d,a,a+d$. In GP: $\frac ar,a,ar$.`],
      ["Sums that collapse", r`Split into a difference: $\frac1{n(n+k)}=\frac1k\left(\frac1n-\frac1{n+k}\right)$; $\frac{2n+1}{n^2(n+1)^2}=\frac1{n^2}-\frac1{(n+1)^2}$.`, r`AP times GP: write $S$, multiply by the ratio, subtract.`, r`$\sum n=\frac{n(n+1)}2$, $\sum n^2=\frac{n(n+1)(2n+1)}6$, $\sum n^3=\left(\frac{n(n+1)}2\right)^2$.`]],
    [["a product is fixed, least sum wanted", "AM ≥ GM."], ["terms with squares of neighbours below", "look for a difference."], [r`$\sum k\cdot2^k$`, "multiply by 2 and subtract."]],
    [r`AM $\ge$ GM needs positive numbers, and equality must be possible.`, r`$a_1=S_1$; the formula $S_n-S_{n-1}$ starts at $n=2$.`],
    [num("seq-1", "main", r`Find $\displaystyle\sum_{k=1}^{10}k\cdot2^k$.`, 18434, r`1. $S=\sum k2^k$ and $2S=\sum k2^{k+1}$.
2. $2S-S=10\cdot2^{11}-(2+2^2+\cdots+2^{10})$.
3. $=20480-2046=18434$.`),
      num("seq-2", "advanced", r`Find $\displaystyle\sum_{r=1}^{9}\frac{2r+1}{r^2(r+1)^2}$.`, 0.99, r`1. $\frac{2r+1}{r^2(r+1)^2}=\frac1{r^2}-\frac1{(r+1)^2}$.
2. The sum collapses to $1-\frac1{100}=0.99$.`)]),
  note("mat11-ch09", "Triangles, reflections and families of lines, often with a least length or area.",
    [["Tools", r`Distance from $(x_1,y_1)$ to $ax+by+c=0$: $\frac{|ax_1+by_1+c|}{\sqrt{a^2+b^2}}$.`, r`Foot and image: $\frac{x-x_1}a=\frac{y-y_1}b=-k\frac{ax_1+by_1+c}{a^2+b^2}$ with $k=1$ for the foot, $k=2$ for the image.`, r`Angle: $\tan\theta=\left|\frac{m_1-m_2}{1+m_1m_2}\right|$.`],
      ["Triangle centres", r`Centroid divides the line from orthocentre to circumcentre in $2:1$.`, r`Incentre: $\left(\frac{ax_1+bx_2+cx_3}{a+b+c},\dots\right)$. Right triangle: orthocentre at the right angle, circumcentre at the middle of the hypotenuse.`],
      ["Families", r`Lines through the meeting point of $L_1$ and $L_2$: $L_1+\lambda L_2=0$.`]],
    [["light ray or shortest path touching a line", "reflect one point and join straight."], ["line through a fixed point with positive intercepts", r`$\frac ha+\frac kb=1$, then AM–GM.`], ["a line with one free constant", "it passes through a fixed point. Find it."]],
    ["Vertical lines have no slope; check them separately.", "“Distance between parallel lines” needs equal coefficients first."],
    [num("lin-1", "main", r`A ray from $A(1,3)$ is reflected by the $x$-axis at $(p,0)$ and passes through $B(5,1)$. The length of the path is $L$. Find $p+L^2$.`, 36, r`1. Reflect $A$: $A'(1,-3)$. The line $A'B$ has slope $1$, so it meets the axis at $p=4$.
2. $L=A'B=\sqrt{16+16}$, so $L^2=32$.
3. $p+L^2=36$.`),
      num("lin-2", "advanced", r`A line through $(2,3)$ meets the positive axes. Find the least possible sum of its intercepts, to two decimal places.`, [9.89, 9.9], r`1. $\frac2a+\frac3b=1$.
2. $a+b=(a+b)\left(\frac2a+\frac3b\right)=5+\frac{2b}a+\frac{3a}b\ge5+2\sqrt6$.
3. About $9.90$.`)]),
  note("mat11-ch12", "Limits by series or standard forms, usually with unknown constants to find.",
    [["Series near 0", r`$\sin x=x-\frac{x^3}6$, $\cos x=1-\frac{x^2}2+\frac{x^4}{24}$, $\tan x=x+\frac{x^3}3$.`, r`$e^x=1+x+\frac{x^2}2$, $\ln(1+x)=x-\frac{x^2}2+\frac{x^3}3$.`],
      ["Forms", r`$1^\infty$: $\lim f^g=e^{\lim g(f-1)}$.`, r`$\frac00$ or $\frac\infty\infty$: L'Hôpital, but series are faster with $\sin$, $\cos$, $e^x$ together.`, r`At infinity: divide by the largest power.`]],
    [["unknown constants, finite limit", "every lower power on top must vanish."], [r`$\frac{1-\cos g}{\dots}$ with $g\to0$`, r`replace by $\frac{g^2}2$.`], ["[x] or |x| in the limit", "left and right limits separately."]],
    [r`$\lim_{x\to0}\frac{|x|}x$ does not exist.`, "Keep enough terms in the series: the first power that does not cancel."],
    [num("lim-1", "main", r`Find $\displaystyle\lim_{x\to0}\frac{1-\cos(1-\cos2x)}{x^4}$.`, 2, r`1. $1-\cos2x\approx2x^2$.
2. $1-\cos g\approx\frac{g^2}2=\frac{4x^4}2=2x^4$.
3. The limit is $2$.`),
      num("lim-2", "advanced", r`Find $\displaystyle\lim_{x\to0}\frac{e-(1+x)^{1/x}}{x}$ to two decimal places.`, [1.35, 1.36], r`1. $(1+x)^{1/x}=e^{\frac1x\ln(1+x)}=e^{1-\frac x2+\cdots}=e\left(1-\frac x2+\cdots\right)$.
2. $e-(1+x)^{1/x}\approx\frac{ex}2$.
3. The limit is $\frac e2\approx1.36$.`)]),
  note("mat11-ch13", "Mean and variance with a wrong or missing entry. Easy marks in Main.",
    [["Two numbers hold everything", r`$\sum x=n\bar x$ and $\sum x^2=n(\sigma^2+\bar x^2)$. Correct these two, then find the new mean and variance.`, r`$\sigma^2=\frac{\sum x^2}n-\bar x^2$.`, r`$y=ax+b$: mean $a\bar x+b$, variance $a^2\sigma^2$.`],
      ["Two groups together", r`$\sigma^2=\frac{n_1(\sigma_1^2+d_1^2)+n_2(\sigma_2^2+d_2^2)}{n_1+n_2}$, where $d$ is the distance of each mean from the joint mean.`, r`First $n$ natural numbers: variance $\frac{n^2-1}{12}$.`]],
    [["“wrongly read as”", "subtract the wrong one, add the right one, in both sums."], ["two unknown entries", r`find $a+b$ and $a^2+b^2$, then $ab$.`], ["mean deviation", "about the median it is least."]],
    ["Adding a constant does not change the variance.", "Use the new mean, not the old one, in the new variance."],
    [num("sta-1", "main", r`Ten observations have mean $10$ and variance $4$. One of them, $12$, was wrongly written as $8$. Find the correct variance.`, 3.84, r`1. $\sum x=100$ and $\sum x^2=10(4+100)=1040$.
2. Corrected: $\sum x=104$, $\sum x^2=1040-64+144=1120$.
3. Variance $=112-10.4^2=3.84$.`),
      num("sta-2", "advanced", r`The five numbers $3,5,7,a,b$ have mean $7$ and variance $9.2$. Find $ab$.`, 96, r`1. $a+b=35-15=20$.
2. $\sum x^2=5(9.2+49)=291$, so $a^2+b^2=291-83=208$.
3. $ab=\frac{400-208}2=96$.`)]),
  note("mat12-ch01", "Counting relations and functions, and testing one-one and onto.",
    [["Relations", "Reflexive: every (a, a). Symmetric: (a, b) brings (b, a). Transitive: (a, b) and (b, c) bring (a, c).", r`On $n$ elements: $2^{n^2}$ relations, $2^{n^2-n}$ reflexive, $2^{n(n+1)/2}$ symmetric.`, "An equivalence relation is the same as a split into classes. Count the splits."],
      ["Functions from m to n elements", r`All: $n^m$. One-one: $\frac{n!}{(n-m)!}$. Onto: inclusion–exclusion.`, r`One-one test: $f'$ keeps one sign, or $f(a)=f(b)$ forces $a=b$. Onto: range $=$ codomain.`, r`$(g\circ f)^{-1}=f^{-1}\circ g^{-1}$.`]],
    [["“equivalence relations containing (1,2)”", "put 1 and 2 in one class and split the rest."], [r`$f(f(x))=x$`, "pairs are swapped or points stay fixed."], ["f is its own inverse", r`its graph is symmetric about $y=x$.`]],
    ["A relation can be both symmetric and antisymmetric (equality).", "Changing the codomain can change onto into not onto."],
    [num("rel-1", "main", r`How many equivalence relations on $\{1,2,3,4\}$ contain $(1,2)$?`, 5, r`1. 1 and 2 must be in the same class, so treat them as one object.
2. Splits of 3 objects: $1+3+1=5$.`),
      num("rel-2", "advanced", r`How many functions $f:\{1,2,3,4\}\to\{1,2,3,4\}$ satisfy $f(f(x))=x$ for every $x$?`, 10, r`1. Each element stays fixed or is swapped with one other.
2. No swap: 1. One swap: $\binom42=6$. Two swaps: 3.
3. Total 10.`)]),
  note("mat12-ch02", "Principal values far outside the basic interval, and sums of tan⁻¹ that collapse.",
    [["Principal ranges", r`$\sin^{-1}$: $[-\frac\pi2,\frac\pi2]$; $\cos^{-1}$: $[0,\pi]$; $\tan^{-1}$: $(-\frac\pi2,\frac\pi2)$.`, r`$\sin^{-1}x+\cos^{-1}x=\frac\pi2$; $\cos^{-1}(-x)=\pi-\cos^{-1}x$.`],
      ["Joining", r`$\tan^{-1}x+\tan^{-1}y=\tan^{-1}\frac{x+y}{1-xy}$ when $xy<1$; add $\pi$ when $xy>1$ and both are positive.`, r`$\tan^{-1}\frac{a-b}{1+ab}=\tan^{-1}a-\tan^{-1}b$: the key to long sums.`, r`$2\tan^{-1}x=\sin^{-1}\frac{2x}{1+x^2}$ only for $|x|\le1$.`]],
    [[r`$\sin^{-1}(\sin10)$`, r`find the angle in $[-\frac\pi2,\frac\pi2]$ with the same sine.`], [r`$\tan^{-1}\frac1{n^2+n+1}$`, r`$=\tan^{-1}(n+1)-\tan^{-1}n$.`], ["mixed inverse functions", "draw a right triangle."]],
    [r`$\sin^{-1}(\sin x)=x$ only inside the principal range.`, r`Angles without a degree sign are in radians.`],
    [one("inv-1", "main", r`$\sin^{-1}(\sin10)+\cos^{-1}(\cos10)$ equals`, [r`$7\pi-20$`, "$0$", r`$\pi$`, r`$20-6\pi$`], "A", r`1. $3\pi-10\approx-0.58$ is in $[-\frac\pi2,\frac\pi2]$ and $\sin(3\pi-10)=\sin10$.
2. $4\pi-10\approx2.57$ is in $[0,\pi]$ and has the same cosine as $10$.
3. Sum $=7\pi-20$.`),
      num("inv-2", "advanced", r`Let $S=\displaystyle\sum_{n=1}^{9}\tan^{-1}\frac1{n^2+n+1}$. Find $\tan S$ to two decimal places.`, [0.81, 0.82], r`1. Each term is $\tan^{-1}(n+1)-\tan^{-1}n$.
2. $S=\tan^{-1}10-\tan^{-1}1$.
3. $\tan S=\frac{10-1}{1+10}=\frac9{11}\approx0.82$.`)]),
  note("mat12-ch03", "Powers of a matrix, counting matrices with a condition, symmetric and orthogonal matrices.",
    [["Powers", r`Split $A=I+N$ with $N^2=0$ or $N^3=0$ and use the binomial theorem.`, r`Find $A^2$ and $A^3$; look for a pattern or for $A^k=I$.`, r`Cayley–Hamilton for $2\times2$: $A^2-(\operatorname{tr}A)A+|A|I=0$.`],
      ["Types", r`$A=\frac{A+A^T}2+\frac{A-A^T}2$: symmetric plus skew. A skew matrix has zeros on the diagonal.`, r`Orthogonal: $AA^T=I$, so $|A|=\pm1$.`, r`$\operatorname{tr}(AA^T)$ is the sum of the squares of all entries.`]],
    [[r`sum of the entries on the diagonal of $A^TA$`, "sum of squares: count the non-zero entries."], [r`$A^{2026}$`, "period or binomial."], [r`$PAP^T$ raised to a power`, r`$P^TP=I$ makes it collapse.`]],
    [r`$AB\ne BA$, so $(A+B)^2\ne A^2+2AB+B^2$ in general.`, r`$AB=0$ does not mean $A=0$ or $B=0$.`],
    [num("mat-1", "main", r`$A=\begin{pmatrix}1&2\\0&1\end{pmatrix}$. Find the sum of all entries of $A+A^2+\cdots+A^{10}$.`, 130, r`1. $A^n=\begin{pmatrix}1&2n\\0&1\end{pmatrix}$, with entry sum $2+2n$.
2. $\sum_{n=1}^{10}(2+2n)=20+110=130$.`),
      num("mat-2", "advanced", r`How many symmetric $3\times3$ matrices with entries from $\{-1,0,1\}$ have $\operatorname{tr}(A^2)=4$?`, 84, r`1. For symmetric $A$, $\operatorname{tr}(A^2)$ is the sum of squares of all entries: (non-zero diagonal entries) $+2\times$(non-zero entries above it).
2. Diagonal 0, above 2: $\binom32\cdot2^2=12$.
3. Diagonal 2, above 1: $\binom32\cdot2^2\cdot3\cdot2=72$.
4. Total $84$.`)]),
  note("mat12-ch04", "Systems with a parameter, adjoint and determinant powers. Nearly every paper.",
    [["Determinant rules", r`$|kA|=k^n|A|$; $|AB|=|A||B|$; $|\operatorname{adj}A|=|A|^{n-1}$; $\operatorname{adj}(kA)=k^{n-1}\operatorname{adj}A$; $\operatorname{adj}(\operatorname{adj}A)=|A|^{n-2}A$.`, "Make zeros by row operations before expanding."],
      ["Systems of three equations", r`$D\ne0$: one solution.`, r`$D=0$ and some $D_x,D_y,D_z\ne0$: no solution.`, r`$D=0$ and all three are $0$: usually infinitely many. Check that the planes are not parallel.`, r`All right sides $0$: a non-zero solution exists only when $D=0$.`]],
    [["“infinitely many solutions”", "make one equation a mixture of the other two."], [r`$|\operatorname{adj}(\dots)|$ in layers`, "work from the inside out."], ["determinant of a 3×3 with a, b, c in a cycle", r`$a^3+b^3+c^3-3abc$ up to sign.`]],
    [r`$|2A|$ is $8|A|$ for a $3\times3$ matrix, not $2|A|$.`, r`$D=0$ alone does not decide between none and many.`],
    [num("det-1", "main", r`Find the sum of all real $k$ for which $x+y+kz=1,\ x+ky+z=1,\ kx+y+z=-2$ has **no** solution.`, 1, r`1. $D=0$ gives $(k-1)^2(k+2)=0$.
2. $k=1$: the same left side equals $1$ and $-2$. No solution.
3. $k=-2$: adding all three gives $0=0$, so there are infinitely many.
4. Only $k=1$; the sum is $1$.`),
      num("det-2", "advanced", r`$A$ is a $3\times3$ matrix with $|A|=2$. Find $|3\operatorname{adj}(2A)|$.`, 6912, r`1. $\operatorname{adj}(2A)=2^2\operatorname{adj}A$.
2. So the matrix is $12\operatorname{adj}A$.
3. $12^3|A|^2=1728\times4=6912$.`)]),
  note("mat12-ch05", "Points where a function is not differentiable, unknown constants, and derivatives of inverse or implicit functions.",
    [["Smooth or not", r`Continuous: left limit $=$ right limit $=f(a)$. Differentiable: also equal left and right slopes.`, r`$|g(x)|$ has a corner at a simple root of $g$. $(x-a)|x-a|$ has none.`, r`$\max(f,g)$ can have a corner where $f=g$ with different slopes.`],
      ["Derivatives", r`$y=f^g$: take logs. Parametric: $\frac{d^2y}{dx^2}=\frac{d}{dt}\left(\frac{dy}{dx}\right)\div\frac{dx}{dt}$.`, r`Inverse $g$: $g'(f(x))=\frac1{f'(x)}$ and $g''(f(x))=-\frac{f''(x)}{f'(x)^3}$.`],
      ["Theorems", r`Rolle and mean value: $f'(c)=\frac{f(b)-f(a)}{b-a}$ for some $c$ inside. Use them to prove roots exist.`]],
    [["number of points not differentiable", "draw it; check every root inside |·| and every join."], [r`$f(x+y)=f(x)f(y)$`, r`use $f'(x)=f'(0)f(x)$.`], ["derivative of an inverse at a number", r`first find the $x$ with $f(x)=$ that number.`]],
    ["Differentiable means continuous, not the other way round.", r`$g'(4)$ uses $f'$ at the matching $x$, not at $4$.`],
    [num("con2-1", "main", r`At how many points is $f(x)=\max(x^2,\ 2-|x|)$ not differentiable?`, 3, r`1. $x^2=2-|x|$ gives $|x|=1$. At $\pm1$ the slopes $2x$ and $\mp1$ differ: two corners.
2. Between them $f=2-|x|$, with a corner at $0$.
3. Three points.`),
      num("con2-2", "advanced", r`$g$ is the inverse of $f(x)=x^3+2x+1$. Find $-125\,g''(4)$.`, 6, r`1. $f(1)=4$, $f'(1)=5$, $f''(1)=6$.
2. $g''(4)=-\frac{f''(1)}{f'(1)^3}=-\frac6{125}$.
3. The answer is $6$.`)]),
  note("mat12-ch06", "Greatest and least values, number of real roots, and where a function rises.",
    [["Rise, fall and turning points", r`$f'>0$ rising, $f'<0$ falling. A turning point needs $f'$ to change sign.`, "On a closed interval compare the end values with the turning values."],
      ["Number of roots", r`A cubic has three different real roots when the two turning values have opposite signs.`, r`Between two roots of $f$ there is a root of $f'$.`],
      ["Setting up", "Write the quantity with one variable, note its allowed range, then differentiate.", r`Tangent: slope $f'(x_1)$; normal: $-\frac1{f'(x_1)}$. Curves cut at right angles when $m_1m_2=-1$.`]],
    [["“for how many k does the equation have …”", r`draw $y=f(x)$ and slide the line $y=-k$.`], ["largest area or volume", "choose an angle or a half-width as the variable."], [r`$f'(x)\ge0$ for all $x$ in a family`, r`quadratic: $a>0$ and $D\le0$.`]],
    [r`$f'(c)=0$ alone does not give a maximum or minimum ($x^3$ at $0$).`, "Do not forget points where the derivative does not exist."],
    [num("aod-1", "main", r`A rectangle has its base on the $x$-axis and its upper corners on $y=12-x^2$. Find its greatest area.`, 32, r`1. Area $A=2x(12-x^2)$.
2. $A'=24-6x^2=0$ gives $x=2$.
3. $A=4\times8=32$.`),
      num("aod-2", "advanced", r`For how many integers $k$ does $x^3-12x+k=0$ have three different real roots?`, 31, r`1. $f'=3x^2-12=0$ at $x=\pm2$.
2. Values: $f(-2)=16+k$ and $f(2)=k-16$.
3. Opposite signs: $-16<k<16$, so $31$ integers.`)]),
  note("mat12-ch08", "Area between two curves, often a parabola with a line or a modulus graph.",
    [["Method", "Sketch, find the meeting points, decide which curve is on top, then integrate the difference.", r`Integrate along $y$ when each horizontal line meets the region once.`],
      ["Ready results", r`Parabola $y^2=4ax$ and line $y=mx$: $\frac{8a^2}{3m^3}$.`, r`$y^2=4ax$ and $x^2=4by$: $\frac{16ab}3$.`, r`Parabola $y=ax^2+bx+c$ cut by a line at $x_1,x_2$: $\frac{|a|}6|x_1-x_2|^3$. Ellipse: $\pi ab$.`]],
    [["modulus in x and y", "the picture is symmetric; do one part and multiply."], ["min or max in the region", "split where the curves meet."], [r`$\{(x,y):\dots\le y\le\dots\}$`, "read it as top and bottom curve."]],
    ["Area below the axis must be added as positive.", "Check that the meeting points are inside the region."],
    [num("are-1", "main", r`Find the area enclosed by $y^2=4x$ and $y=2x-4$.`, 9, r`1. $x=\frac{y+4}2$ in $y^2=4x$: $y^2-2y-8=0$, so $y=-2,4$.
2. Area $=\int_{-2}^4\left(\frac{y+4}2-\frac{y^2}4\right)dy$.
3. $=\left[\frac{y^2}4+2y-\frac{y^3}{12}\right]_{-2}^{4}=9$.`),
      num("are-2", "advanced", r`Find the area of $\{(x,y):x^2\le y\le2-|x|\}$ to two decimal places.`, [2.33, 2.34], r`1. The region is symmetric. For $x\ge0$: $x^2=2-x$ at $x=1$.
2. $2\int_0^1(2-x-x^2)dx=2\left(2-\frac12-\frac13\right)=\frac73$.
3. About $2.33$.`)]),
  note("mat12-ch09", "Linear equations with a starting value, and equations that separate after a substitution.",
    [["Which type?", r`**Separable:** $f(y)dy=g(x)dx$.`, r`**Same degree everywhere:** put $y=vx$.`, r`**Linear:** $\frac{dy}{dx}+Py=Q$. Multiply by $e^{\int P\,dx}$: $y\cdot IF=\int Q\cdot IF\,dx+C$.`, r`**Depends on $ax+by$:** put $u=ax+by$.`, r`**Bernoulli:** $\frac{dy}{dx}+Py=Qy^n$; divide by $y^n$ and put $u=y^{1-n}$.`],
      ["Exact pieces", r`$x\,dy+y\,dx=d(xy)$; $\frac{x\,dy-y\,dx}{x^2}=d\left(\frac yx\right)$; $x\,dx+y\,dy=\frac12d(x^2+y^2)$.`]],
    [["y appears with a square, x only once", r`treat $x$ as a function of $y$.`], [r`$x\,dy-y\,dx$`, r`divide by $x^2$, $y^2$ or $x^2+y^2$.`], ["an integral with f inside", "differentiate to get the equation."]],
    [r`Divide to make the coefficient of $\frac{dy}{dx}$ equal to 1 before finding $P$.`, "Put the constant C before using the starting value."],
    [num("deq-1", "main", r`If $x\frac{dy}{dx}+2y=x^2$ and $y(1)=1$, find $y(2)$ to two decimal places.`, [1.18, 1.19], r`1. $\frac{dy}{dx}+\frac2xy=x$, with $IF=x^2$.
2. $x^2y=\frac{x^4}4+C$ and $C=\frac34$.
3. $y(2)=1+\frac3{16}=1.1875$.`),
      num("deq-2", "advanced", r`If $\frac{dy}{dx}=(x+y)^2$ and $y(0)=0$, find $y\left(\frac\pi4\right)$ to two decimal places.`, [0.21, 0.22], r`1. $u=x+y$: $\frac{du}{dx}=1+u^2$.
2. $\tan^{-1}u=x$, so $y=\tan x-x$.
3. $y=1-\frac\pi4\approx0.21$.`)]),
  note("mat12-ch10", "Lengths with dot products, areas with cross products, and a vector found from conditions.",
    [["Dot and cross", r`$|\vec a+\vec b|^2=a^2+b^2+2\vec a\cdot\vec b$. Projection of $\vec a$ on $\vec b$: $\frac{\vec a\cdot\vec b}{|\vec b|}$.`, r`$|\vec a\times\vec b|^2+(\vec a\cdot\vec b)^2=a^2b^2$.`, r`Triangle area $\frac12|\vec a\times\vec b|$.`],
      ["Three vectors", r`$[\vec a\,\vec b\,\vec c]=0$ means they lie in one plane. Box volume $=|[\vec a\,\vec b\,\vec c]|$; tetrahedron: one sixth.`, r`$\vec a\times(\vec b\times\vec c)=(\vec a\cdot\vec c)\vec b-(\vec a\cdot\vec b)\vec c$.`]],
    [["vector in the plane of a and b", r`write $\vec c=\lambda\vec a+\mu\vec b$.`], [r`$\vec a\times\vec b=\vec a\times\vec c$`, r`$\vec b-\vec c$ is parallel to $\vec a$.`], ["sum of unit vectors is zero", "square it."]],
    [r`$\vec a\cdot\vec b=\vec a\cdot\vec c$ does not give $\vec b=\vec c$.`, r`$(\vec a\times\vec b)\times\vec c\ne\vec a\times(\vec b\times\vec c)$.`],
    [num("vec-1", "main", r`$\vec a,\vec b$ are unit vectors with $|\vec a+\vec b|=\sqrt3$. Find $|2\vec a-3\vec b|^2$.`, 7, r`1. $3=2+2\vec a\cdot\vec b$, so $\vec a\cdot\vec b=\frac12$.
2. $4+9-12\cdot\frac12=7$.`),
      num("vec-2", "advanced", r`$\vec a=\hat i+\hat j$ and $\vec b=\hat j+\hat k$. $\vec c$ lies in their plane, $\vec c\perp\vec a$ and $\vec c\cdot\vec b=3$. Find $|\vec c|^2$.`, 6, r`1. $\vec c=\lambda\vec a+\mu\vec b$ with $\vec a\cdot\vec a=\vec b\cdot\vec b=2$ and $\vec a\cdot\vec b=1$.
2. $2\lambda+\mu=0$ and $\lambda+2\mu=3$: $\lambda=-1,\mu=2$.
3. $\vec c=-\hat i+\hat j+2\hat k$ and $|\vec c|^2=6$.`)]),
  note("mat12-ch11", "Shortest distance between lines, foot and image of a point. Two questions in many Main papers.",
    [["Lines", r`Point on a line: $(x_1+a\lambda,\ y_1+b\lambda,\ z_1+c\lambda)$. Almost every question starts here.`, r`Skew lines: $d=\frac{|(\vec a_2-\vec a_1)\cdot(\vec d_1\times\vec d_2)|}{|\vec d_1\times\vec d_2|}$. Parallel: $\frac{|(\vec a_2-\vec a_1)\times\vec d|}{|\vec d|}$.`, r`The lines meet when the skew formula gives $0$ (and they are not parallel).`],
      ["Planes (Advanced)", r`Distance from a point: $\frac{|ax_1+by_1+cz_1+d|}{\sqrt{a^2+b^2+c^2}}$.`, r`Plane through two lines: normal $\vec d_1\times\vec d_2$.`, r`$l^2+m^2+n^2=1$ for direction cosines.`]],
    [["foot of the perpendicular", r`general point, then dot product with the direction $=0$.`], ["image of a point in a line", "foot × 2 − point."], ["line that cuts two given lines", "take one general point on each and compare directions."]],
    ["Write the line in standard form first: the coefficient of x must be +1.", r`Use different letters ($\lambda,\mu$) for the two lines.`],
    [num("thd-1", "main", r`The shortest distance between $\frac{x-1}1=\frac{y-2}{-1}=\frac{z-1}1$ and $\frac{x-2}2=\frac{y+1}1=\frac{z+1}2$ is $d$. Find $d^2$.`, 4.5, r`1. $\vec d_1\times\vec d_2=(-3,0,3)$.
2. $\vec a_2-\vec a_1=(1,-3,-2)$; the dot product is $-9$.
3. $d=\frac9{3\sqrt2}$, so $d^2=4.5$.`),
      num("thd-2", "advanced", r`The image of $(3,4,5)$ in the line $\frac x1=\frac{y-1}2=\frac{z-2}2$ is $(\alpha,\beta,\gamma)$. Find $3(\alpha+\beta+\gamma)$.`, 32, r`1. General point $(t,1+2t,2+2t)$. The join has direction $(t-3,2t-3,2t-3)$.
2. Dot with $(1,2,2)$: $9t-15=0$, so $t=\frac53$.
3. Foot $\left(\frac53,\frac{13}3,\frac{16}3\right)$; image $\left(\frac13,\frac{14}3,\frac{17}3\right)$.
4. Sum $=\frac{32}3$, so the answer is $32$.`)]),
  note("mat12-ch13", "Bayes' theorem, repeated trials and a probability distribution with mean and variance.",
    [["Core rules", r`$P(A|B)=\frac{P(A\cap B)}{P(B)}$. Independent: $P(A\cap B)=P(A)P(B)$.`, r`Total probability: $P(E)=\sum P(H_i)P(E|H_i)$. Bayes: $P(H_i|E)=\frac{P(H_i)P(E|H_i)}{P(E)}$.`],
      ["Distributions", r`$E(X)=\sum xp$, $\operatorname{Var}X=E(X^2)-E(X)^2$.`, r`Binomial: $\binom nrp^rq^{n-r}$, mean $np$, variance $npq$.`, r`Repeat until success: a geometric series.`]],
    [["“given that … find the chance it came from”", "Bayes. Make a small table."], ["“until”", "add the infinite GP."], ["at least one", r`$1-P(\text{none})$.`]],
    ["Mutually exclusive is not independent.", "Without replacement the chances change after each draw."],
    [num("pro-1", "main", r`Box I has 2 red and 3 black balls; box II has 4 red and 1 black. A box is picked at random and two balls are drawn together. Both are red. Find the probability that it was box II, to two decimal places.`, [0.85, 0.86], r`1. $P(\text{both red}|I)=\frac1{10}$ and $P(\text{both red}|II)=\frac6{10}$.
2. Bayes with equal chances: $\frac6{6+1}=\frac67\approx0.86$.`),
      num("pro-2", "advanced", r`A fair die is thrown until a six appears. Find the probability that the number of throws is even, to two decimal places.`, [0.45, 0.46], r`1. Six first at throw 2, 4, 6, …: $\frac56\cdot\frac16+\left(\frac56\right)^3\frac16+\cdots$
2. GP: $\frac{5/36}{1-25/36}=\frac5{11}\approx0.45$.`)]),
];
