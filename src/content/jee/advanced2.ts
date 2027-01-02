import { multi, r, type Practice } from "./types";

/**
 * Advanced set, part 2: "one or more correct" questions, so that with advanced.ts every chapter with a note has at least one. Original
 * questions. Every option is written with its truth and reason; the key and the solution are made from that, and
 * checks.advanced2.ts works out each statement another way.
 */
type Line = [truth: boolean, statement: string, reason: string];
const st = (id: string, stem: string, lines: [Line, Line, Line, Line]): Practice[] => [
  multi(id, "advanced", `${stem ? `${stem} ` : ""}Which statements are true?`, lines.map((l) => l[1]) as [string, string, string, string], lines.flatMap((l, i) => (l[0] ? ["ABCD"[i]] : [])).join(","), lines.map((l, i) => `**${"ABCD"[i]} is ${l[0]}.** ${l[2]}`).join("\n")),
];

export const ADVANCED_SET2: Record<string, Practice[]> = {
  "mat11-ch01": st("a2-set", "Each of 100 students takes at least one of Mathematics (60 students), Physics (50) and Chemistry (40).", [
    [true, "If 10 students take all three, exactly 30 take exactly two.", r`Let $e_1,e_2,e_3$ take exactly one, two, three. $e_1+e_2+e_3=100$ and $e_1+2e_2+3e_3=150$ give $e_2+2e_3=50$. With $e_3=10$, $e_2=30$.`],
    [true, "It is possible that no student takes all three.", r`$e_2=50$, $e_1=50$ works: 25 take M and P, 15 M and C, 10 P and C.`],
    [true, "At most 25 students take all three.", r`$e_2\ge0$ gives $e_3\le25$, and $e_3=25$ works with 35, 25 and 15 students taking only one subject.`],
    [true, "If 10 students take all three, exactly 60 take exactly one.", r`$e_1=100-30-10=60$.`]]),
  "mat11-ch02": st("a2-fun", r`Let $[x]$ be the greatest integer not above $x$ and $\{x\}=x-[x]$.`, [
    [true, r`$\{x\}+\{-x\}=1$ for every $x$ that is not an integer.`, r`$[-x]=-[x]-1$ for such $x$, so the sum is $-[x]-[-x]=1$.`],
    [true, r`The range of $[x]+[-x]$ is $\{-1,0\}$.`, r`It is $0$ at integers and $-1$ elsewhere.`],
    [true, r`$\{2x\}=2\{x\}$ whenever $\{x\}<\dfrac12$.`, r`$2x=2[x]+2\{x\}$ and $0\le2\{x\}<1$.`],
    [true, r`$\{x\}=\dfrac x5$ has exactly four real solutions.`, r`Let $x=n+f$. Then $n+f=5f$, so $f=\frac n4$ with $0\le f<1$: $n=0,1,2,3$.`]]),
  "mat11-ch03": st("a2-tri", r`A triangle has sides $5$, $7$ and $8$.`, [
    [true, r`The angle opposite the side $7$ is $60^\circ$.`, r`$\cos\theta=\frac{25+64-49}{2\cdot5\cdot8}=\frac12$.`],
    [false, r`Its area is $20\sqrt3$.`, r`Area $=\frac12\cdot5\cdot8\cdot\frac{\sqrt3}2=10\sqrt3$.`],
    [true, r`The radius of its incircle is $\sqrt3$.`, r`$s=10$, so $r=\frac{10\sqrt3}{10}=\sqrt3$.`],
    [false, r`The radius of its circumcircle is $\dfrac{14}{\sqrt3}$.`, r`$2R=\frac7{\sin60^\circ}=\frac{14}{\sqrt3}$, so $R=\frac7{\sqrt3}$.`]]),
  "mat11-ch04": st("a2-inq", "", [
    [false, r`The solution set of $x^2<|x|$ is $(-1,1)$.`, r`$|x|(|x|-1)<0$ needs $0<|x|<1$, so $0$ is left out.`],
    [true, r`The solution set of $|x-1|+|x-3|\le4$ is $[0,4]$.`, r`Between 1 and 3 the sum is 2. Outside it grows by 2 per unit, and reaches 4 at $x=0$ and $x=4$.`],
    [true, r`The solution set of $\dfrac{x-1}{x-2}>2$ is $(2,3)$.`, r`$\frac{x-1}{x-2}-2=\frac{3-x}{x-2}>0$ gives $2<x<3$.`],
    [false, r`If $x,y>0$ and $x+y=6$, the greatest value of $x^2y$ is $27$.`, r`AM–GM on $\frac x2,\frac x2,y$: $\frac{x^2y}4\le2^3$, so the greatest value is $32$, at $x=4,\ y=2$.`]]),
  "mat11-ch06": st("a2-pnc", "All letters of the word SUCCESS are arranged in a row.", [
    [true, r`There are $420$ different arrangements.`, r`$\frac{7!}{3!\,2!}=420$.`],
    [false, r`In $144$ of them no two S are next to each other.`, r`C, C, U, E in $\frac{4!}{2!}=12$ ways, then 3 of 5 gaps: $12\times10=120$.`],
    [true, r`In $60$ of them the first and the last letter are both S.`, r`The middle has S, C, C, U, E: $\frac{5!}{2!}=60$.`],
    [false, r`In $180$ of them the two C are together.`, r`Tie the two C: $\frac{6!}{3!}=120$.`]]),
  "mat11-ch07": st("a2-bin", r`Let $(1+x+x^2)^5=a_0+a_1x+\dots+a_{10}x^{10}$.`, [
    [false, r`$a_8=10$`, r`By symmetry $a_8=a_2=\binom52+\binom51=15$.`],
    [true, r`$a_5=51$`, r`Choose $x^2$ $k$ times and $x$ $5-2k$ times: $1+20+30=51$.`],
    [true, r`$a_0+a_2+\dots+a_{10}=122$`, r`Put $x=1$ and $x=-1$: $\frac{3^5+1}2=122$.`],
    [false, r`$a_1+2a_2+\dots+10a_{10}=2430$`, r`Differentiate and put $x=1$: $5\cdot3^4\cdot3=1215$.`]]),
  "mat11-ch08": st("a2-seq", r`Let $S_n=\displaystyle\sum_{k=1}^n\frac k{k^4+k^2+1}$.`, [
    [true, r`$S_{10}=\dfrac{55}{111}$`, r`$\frac k{k^4+k^2+1}=\frac12\left(\frac1{k^2-k+1}-\frac1{k^2+k+1}\right)$, so $S_n=\frac12\left(1-\frac1{n^2+n+1}\right)$. For $n=10$: $\frac12\cdot\frac{110}{111}$.`],
    [false, r`$S_4=\dfrac37$`, r`$S_4=\frac12\cdot\frac{20}{21}=\frac{10}{21}$.`],
    [true, r`$S_n<\dfrac12$ for every $n$.`, r`$\frac1{n^2+n+1}>0$.`],
    [false, r`The least $n$ with $\dfrac12-S_n<10^{-3}$ is $31$.`, r`$n^2+n+1>500$: $n=21$ gives $463$ and $n=22$ gives $507$.`]]),
  "mat11-ch09": st("a2-lin", r`A triangle has vertices $A(0,0)$, $B(4,0)$ and $C(1,3)$.`, [
    [true, r`Its orthocentre is $(1,1)$.`, r`The altitude from $C$ is $x=1$. $BC$ has slope $-1$, so the altitude from $A$ is $y=x$.`],
    [false, r`Its circumradius is $\sqrt{10}$.`, r`The circumcentre has $x=2$ and is equally far from $A$ and $C$: $(2,1)$, so $R=\sqrt5$.`],
    [true, r`The image of $A$ in the line $BC$ is $(4,4)$.`, r`$BC$ is $x+y=4$. The foot from $A$ is $(2,2)$.`],
    [false, r`Its area is $12$.`, r`Area $=\frac12\cdot4\cdot3=6$.`]]),
  "mat12-ch11": st("a2-sp1", r`A solid has the vertices $O(0,0,0)$, $A(1,1,0)$, $B(1,0,1)$ and $C(0,1,1)$.`, [
    [true, r`All six edges have length $\sqrt2$.`, r`Any two of the points differ by 1 in exactly two coordinates.`],
    [false, r`Its volume is $\dfrac16$.`, r`$\frac16\left|\det\begin{pmatrix}1&1&0\\1&0&1\\0&1&1\end{pmatrix}\right|=\frac26=\frac13$.`],
    [true, r`$\left(\frac12,\frac12,\frac12\right)$ is at distance $\dfrac{\sqrt3}2$ from every vertex.`, r`Each coordinate differs by $\frac12$: $\sqrt{\frac34}$.`],
    [false, r`The foot of the perpendicular from $O$ to the face $ABC$ is $\left(\frac12,\frac12,\frac12\right)$.`, r`The solid is a regular tetrahedron, so the foot is the centroid of $ABC$: $\left(\frac23,\frac23,\frac23\right)$.`]]),
  "mat11-ch12": st("a2-lim", "", [
    [true, r`$\displaystyle\lim_{x\to0}\frac{\sin x-x}{x^3}=-\frac16$`, r`$\sin x=x-\frac{x^3}6+\dots$`],
    [false, r`$\displaystyle\lim_{x\to0}(1+2x)^{3/x}=e^5$`, r`The form is $1^\infty$: $e^{\lim\frac3x\cdot2x}=e^6$.`],
    [true, r`$\displaystyle\lim_{x\to\infty}\left(\sqrt{x^2+4x}-x\right)=2$`, r`It equals $\frac{4x}{\sqrt{x^2+4x}+x}\to\frac42$.`],
    [false, r`$\displaystyle\lim_{x\to0}\frac{\sqrt{1-\cos2x}}x=\sqrt2$`, r`$\sqrt{1-\cos2x}=\sqrt2|\sin x|$. The right limit is $\sqrt2$ and the left limit $-\sqrt2$, so the limit does not exist.`]]),
  "mat11-ch13": st("a2-sta", r`Consider the observations $2,4,6,8,10$.`, [
    [false, r`Their standard deviation is $8$.`, r`The variance is $\frac{16+4+0+4+16}5=8$; the standard deviation is $2\sqrt2$.`],
    [true, r`If each observation $x$ is replaced by $3x+1$, the variance becomes $72$.`, r`Adding changes nothing; multiplying by 3 makes the variance $9\times8$.`],
    [true, r`Their mean deviation about the mean is $2.4$.`, r`$\frac{4+2+0+2+4}5=2.4$.`],
    [true, r`Including one more observation $6$ makes the variance $\dfrac{20}3$.`, r`The mean stays 6 and the sum of squares stays 40: $\frac{40}6$.`]]),
  "mat12-ch13": st("a2-pr1", "Two fair dice are thrown.", [
    [true, r`The product of the numbers is even with probability $\dfrac34$.`, r`$1-\left(\frac12\right)^2$.`],
    [true, r`The sum is $7$ or $11$ with probability $\dfrac29$.`, r`$\frac{6+2}{36}$.`],
    [false, r`The sum is a prime number with probability $\dfrac12$.`, r`Sums 2, 3, 5, 7, 11: $1+2+4+6+2=15$ cases, $\frac{15}{36}$.`],
    [true, r`The larger of the two numbers (or both) is $4$ with probability $\dfrac7{36}$.`, r`$4^2-3^2=7$ cases.`]]),
  "mat12-ch01": st("a2-map", "", [
    [true, r`There are $36$ onto functions from $\{1,2,3,4\}$ to $\{1,2,3\}$.`, r`$3^4-3\cdot2^4+3=36$.`],
    [false, r`$f:\mathbb R\to\mathbb R$, $f(x)=\dfrac x{1+|x|}$ is onto.`, r`$|f(x)|<1$ always.`],
    [true, r`$f:\mathbb R\to\mathbb R$, $f(x)=x^3+x$ is one-one and onto.`, r`$f'(x)=3x^2+1>0$, and $f$ runs from $-\infty$ to $\infty$.`],
    [false, r`There are $60$ functions $f:\{1,2,3\}\to\{1,2,3,4,5\}$ with $f(1)<f(2)<f(3)$.`, r`Each choice of 3 values gives one increasing function: $\binom53=10$. ($60$ counts all one-one functions.)`]]),
  "mat12-ch02": st("a2-inv", "", [
    [true, r`$2\tan^{-1}\frac13+\tan^{-1}\frac17=\frac\pi4$`, r`$2\tan^{-1}\frac13=\tan^{-1}\frac34$, and $\frac{3/4+1/7}{1-3/28}=1$.`],
    [false, r`$\sin^{-1}(\sin3)=3$`, r`$3$ is outside $\left[-\frac\pi2,\frac\pi2\right]$. The angle in that range with the same sine is $\pi-3$.`],
    [true, r`$\tan^{-1}x+\tan^{-1}2x=\frac\pi4$ has exactly one real solution.`, r`$2x^2+3x-1=0$. The left side is negative for $x<0$, so only $x=\frac{\sqrt{17}-3}4$ works.`],
    [false, r`$\tan^{-1}2+\tan^{-1}3=-\frac\pi4$`, r`Both angles are positive. Here $xy>1$, so the sum is $\pi+\tan^{-1}(-1)=\frac{3\pi}4$.`]]),
  "mat12-ch04": st("a2-det", r`Consider $x+y+z=6$, $x+2y+3z=10$, $x+2y+\lambda z=\mu$.`, [
    [true, r`For every $\lambda\ne3$ there is exactly one solution.`, r`The determinant is $\lambda-3$.`],
    [true, r`For $\lambda=3,\ \mu=10$ there are infinitely many solutions.`, r`The third equation repeats the second.`],
    [false, r`For $\lambda=3,\ \mu=12$ there are infinitely many solutions.`, r`The second and third equations contradict each other: no solution.`],
    [true, r`For $\lambda=5,\ \mu=12$ the solution is $(3,2,1)$.`, r`Third minus second: $2z=2$. Second minus first: $y+2z=4$, so $y=2$ and $x=3$.`]]),
  "mat12-ch05": st("a2-con", r`Let $f(x)=|x|\sin x$.`, [
    [true, r`$f$ is differentiable at $0$.`, r`$\frac{f(h)}h=\frac{|h|\sin h}h\to0$.`],
    [true, r`$g(x)=[x]\sin\pi x$ is continuous for all real $x$.`, r`$[x]$ jumps only at integers, and there $\sin\pi x=0$.`],
    [false, r`$f$ is twice differentiable at $0$.`, r`Near 0, $f'(x)\approx2|x|$, which has a corner at 0.`],
    [true, r`For $h(x)=x^x$ with $x>0$, $h'(1)=1$.`, r`$h'=x^x(1+\ln x)$.`]]),
  "mat12-ch07": st("a2-int", "", [
    [false, r`$\displaystyle\int_0^\pi|\cos x|\,dx=0$`, r`The integrand is not negative: $2\int_0^{\pi/2}\cos x\,dx=2$.`],
    [false, r`$\displaystyle\int_0^{\pi/2}\frac{\sqrt{\sin x}}{\sqrt{\sin x}+\sqrt{\cos x}}dx=\frac\pi2$`, r`Replace $x$ by $\frac\pi2-x$ and add: $2I=\frac\pi2$, so $I=\frac\pi4$.`],
    [true, r`$\displaystyle\int_0^1x(1-x)^9dx=\frac1{110}$`, r`Replace $x$ by $1-x$: $\frac1{10}-\frac1{11}$.`],
    [true, r`$\textstyle\int_0^{\pi/4}\ln(1+\tan x)\,dx=\frac\pi8\ln2$`, r`Replace $x$ by $\frac\pi4-x$: $1+\tan x$ becomes $\frac2{1+\tan x}$, so $2I=\frac\pi4\ln2$.`]]),
  "mat12-ch08": st("a2-are", "", [
    [true, r`The area between $y=x^2$ and $y=2-x$ is $\dfrac92$.`, r`They meet at $x=-2,1$: $\int_{-2}^1(2-x-x^2)dx=\frac92$.`],
    [true, r`The area between $y^2=4x$ and its latus rectum is $\dfrac83$.`, r`$2\int_0^12\sqrt x\,dx=\frac83$.`],
    [false, r`The area between $y=\sin x$ and the $x$-axis for $0\le x\le2\pi$ is $0$.`, r`Area counts both parts as positive: $2+2=4$.`],
    [true, r`The area inside $x^2+y^2=2$ and above $y=|x|$ is $\dfrac\pi2$.`, r`It is a quarter of the circle of area $2\pi$.`]]),

  "phy11-ch01": st("a2-dim", r`$h$ is Planck's constant, $e$ the charge of the electron, $G$ the gravitational constant and $c$ the speed of light.`, [
    [true, r`$\dfrac h{e^2}$ has the dimensions of resistance.`, r`$\frac{\text{J s}}{\text C^2}=\frac{\text{V}\cdot\text{s}}{\text C}=\frac{\text V}{\text A}$.`],
    [false, r`$\dfrac LR$ (inductance by resistance) has the dimensions of frequency.`, r`It is a time, the time constant.`],
    [true, r`$\sqrt{\dfrac{Gh}{c^3}}$ has the dimensions of length.`, r`$[Gh]=L^5T^{-3}$ and $[c^3]=L^3T^{-3}$; the square root of $L^2$ is $L$.`],
    [true, r`$\epsilon_0E^2$ has the dimensions of pressure.`, r`It is an energy per volume, the same as force per area.`]]),
  "phy11-ch02": st("a2-str", r`A stone is thrown straight up at $20$ m/s from the top of a tower $60$ m high ($g=10$ m/s²).`, [
    [true, r`It reaches the ground after $6$ s.`, r`$60+20t-5t^2=0$ gives $t=6$.`],
    [true, r`Its greatest height above the ground is $80$ m.`, r`$60+\frac{20^2}{20}$.`],
    [true, r`It hits the ground at $40$ m/s.`, r`$v^2=400+2\cdot10\cdot60=1600$.`],
    [false, r`It travels $60$ m in all.`, r`$20$ m up and $80$ m down: $100$ m.`]]),
  "phy11-ch03": st("a2-pro", r`A ball is thrown from level ground with horizontal speed $30$ m/s and vertical speed $40$ m/s ($g=10$ m/s²).`, [
    [false, r`At the top of the path the radius of curvature is $45$ m.`, r`$R=\frac{v^2}g=\frac{900}{10}=90$ m.`],
    [true, r`Its range is $240$ m.`, r`Time of flight $8$ s, $30\times8$.`],
    [false, r`After $2$ s it moves at $45^\circ$ to the horizontal.`, r`After $2$ s $v_y=20$ m/s and $v_x=30$ m/s. They are equal after $1$ s.`],
    [true, r`After $6.25$ s its velocity is perpendicular to the starting velocity.`, r`$30\cdot30+40(40-10t)=0$ gives $t=6.25$ s, before it lands.`]]),
  "phy11-ch04": st("a2-blo", r`A $2$ kg block lies on a $4$ kg block, which stands on a smooth floor. Between the blocks $\mu_s=\mu_k=0.5$. A horizontal force $F$ pulls the lower block ($g=10$ m/s²).`, [
    [true, r`The blocks move together up to $F=30$ N.`, r`Friction can give the upper block at most $a=\mu g=5$ m/s². $F=6\times5$.`],
    [false, r`For $F=18$ N the friction between them is $10$ N.`, r`They move together with $a=3$ m/s². Friction $=2\times3=6$ N, less than its limit.`],
    [true, r`For $F=42$ N the upper block has acceleration $5$ m/s².`, r`It slips, so friction is $10$ N on $2$ kg.`],
    [true, r`For $F=42$ N the lower block has acceleration $8$ m/s².`, r`$\frac{42-10}4=8$.`]]),
  "phy11-ch05": st("a2-spr", r`A $2$ kg block slides at $3$ m/s into a free spring of constant $200$ N/m ($g=10$ m/s²).`, [
    [true, r`On a smooth floor the greatest compression is $0.3$ m.`, r`$\frac12\cdot2\cdot9=\frac12\cdot200x^2$.`],
    [true, r`On a smooth floor, at half of the greatest compression the block still has $75\%$ of its kinetic energy.`, r`The spring energy is $\left(\frac12\right)^2=\frac14$ of the total.`],
    [false, r`On a smooth floor its speed at a compression of $0.15$ m is $1.5$ m/s.`, r`$v=3\sqrt{0.75}=2.6$ m/s.`],
    [false, r`If the floor under the spring has $\mu_k=0.55$, the greatest compression is $0.2$ m.`, r`$9=\frac12\cdot200x^2+0.55\cdot20x$ gives $x=0.25$ m ($6.25+2.75$).`]]),
  "phy11-ch07": st("a2-gra", r`A satellite of mass $m$ moves in a circle at height $R$ above the Earth (radius $R$, surface gravity $g$; rotation of the Earth and air are ignored).`, [
    [true, r`Its speed is $\sqrt{\dfrac{gR}2}$.`, r`$v^2=\frac{GM}{2R}=\frac{gR^2}{2R}$.`],
    [true, r`Putting it into this orbit from rest on the ground needs energy $\dfrac34mgR$.`, r`$-\frac{mgR}4-(-mgR)$.`],
    [false, r`Its period is $2\pi\sqrt{\dfrac{2R}g}$.`, r`$T=2\pi\sqrt{\frac{(2R)^3}{gR^2}}=2\pi\sqrt{\frac{8R}g}$.`],
    [false, r`To leave the Earth from this orbit it needs $\dfrac12mgR$ more energy.`, r`Its total energy is $-\frac14mgR$, so $\frac14mgR$ is enough.`]]),
  "phy11-ch08": st("a2-ela", r`A steel wire ($Y=2\times10^{11}$ Pa) and a copper wire ($Y=1\times10^{11}$ Pa) have equal lengths and equal cross-sections. Their own weight is ignored.`, [
    [false, r`Joined end to end under a load, the copper wire has the greater stress.`, r`The same force acts on the same area: equal stress.`],
    [true, r`Joined end to end under a load, the copper wire stretches twice as much.`, r`$\Delta\ell=\frac{F\ell}{AY}$.`],
    [true, r`Joined end to end under a load, the copper wire stores twice as much energy.`, r`$U=\frac12F\Delta\ell$ with the same $F$.`],
    [true, r`Side by side and stretched equally, the steel wire carries $\dfrac23$ of the load.`, r`Forces are as $Y$: $2:1$.`]]),
  "phy11-ch09": st("a2-flu", r`A wide open tank on the ground is filled with water to a height of $1$ m. A small hole is made in its side at depth $h$ below the surface ($g=10$ m/s²).`, [
    [true, r`Holes at $h=0.2$ m and $h=0.8$ m send the water equally far.`, r`Range $=2\sqrt{h(1-h)}$, the same for $h$ and $1-h$: $0.8$ m.`],
    [true, r`The greatest range is $1$ m.`, r`At $h=0.5$: $2\sqrt{0.25}$.`],
    [false, r`With a liquid of twice the density the water jet would leave at twice the speed.`, r`$v=\sqrt{2gh}$ does not depend on the density.`],
    [true, r`From the hole at $h=0.2$ m the water leaves at $2$ m/s.`, r`$\sqrt{2\cdot10\cdot0.2}$.`]]),
  "phy11-ch10": st("a2-hea", r`$100$ g of ice at $-10\,^\circ$C is put into $100$ g of water at $50\,^\circ$C in a container that takes no heat. (Ice: $0.5$ cal/g °C; melting: $80$ cal/g.)`, [
    [false, r`All the ice melts.`, r`Cooling the water to 0 °C gives $5000$ cal. Warming and melting all the ice needs $500+8000$ cal.`],
    [true, r`The final temperature is $0\,^\circ$C.`, r`Ice and water are left together.`],
    [false, r`About $56.3$ g of ice is left.`, r`$\frac{5000-500}{80}=56.25$ g melts, so $43.75$ g is left.`],
    [true, r`At least $170$ g of water at $50\,^\circ$C would be needed to melt all the ice.`, r`$\frac{8500}{50}=170$.`]]),
  "phy11-ch13": st("a2-shm", r`A $1$ kg block on a spring of constant $100$ N/m oscillates on a smooth floor with amplitude $0.1$ m and period $T$.`, [
    [true, r`Its greatest speed is $1$ m/s.`, r`$\omega A=10\times0.1$.`],
    [false, r`It takes $\dfrac T8$ to go from the centre to half of the amplitude.`, r`$\sin\omega t=\frac12$ gives $\omega t=\frac\pi6$, so $t=\frac T{12}$.`],
    [true, r`At $6$ cm from the centre its speed is $0.8$ m/s.`, r`$\omega\sqrt{A^2-x^2}=10\times0.08$.`],
    [true, r`At half of the amplitude its kinetic energy is three times its potential energy.`, r`The potential energy is $\frac14$ of the total.`]]),
  "phy11-ch14": st("a2-dop", r`A horn of frequency $680$ Hz moves at $34$ m/s through still air, where sound travels at $340$ m/s.`, [
    [true, r`The wavelength in front of the horn is $0.45$ m.`, r`$\frac{340-34}{680}$.`],
    [true, r`A person at rest in front of it hears about $756$ Hz.`, r`$\frac{340}{0.45}=755.6$.`],
    [true, r`A person at rest behind it hears about $618$ Hz.`, r`$680\cdot\frac{340}{374}$.`],
    [false, r`A person riding with the horn towards a wall hears the echo at about $756$ Hz.`, r`The listener also moves towards the echo: $680\cdot\frac{374}{306}\approx831$ Hz.`]]),
  "phy12-ch01": st("a2-chg", r`A charge $+4q$ is fixed at $x=0$ and a charge $-q$ at $x=d$ ($k=\frac1{4\pi\epsilon_0}$).`, [
    [true, r`The electric field is zero at $x=2d$.`, r`$\frac{4kq}{(2d)^2}=\frac{kq}{d^2}$, in opposite directions.`],
    [false, r`The potential is zero at $x=2d$.`, r`$\frac{4kq}{2d}-\frac{kq}d=\frac{kq}d$.`],
    [true, r`The flux through a sphere that encloses both is $\dfrac{3q}{\epsilon_0}$.`, r`Gauss: net charge $3q$.`],
    [false, r`Halfway between them the field is $\dfrac{12kq}{d^2}$.`, r`Both fields point the same way, so they add: $\frac{k(4q+q)}{(d/2)^2}=\frac{20kq}{d^2}$.`]]),
  "phy12-ch03": st("a2-cel", r`A $12$ V cell and a $6$ V cell, each of internal resistance $1\ \Omega$, are in parallel (positive poles together) across a resistor $R=4\ \Omega$.`, [
    [true, r`The current in $R$ is $2$ A.`, r`Equivalent cell: $9$ V with $0.5\ \Omega$. $\frac9{4.5}$.`],
    [true, r`The $6$ V cell is being charged.`, r`The voltage across it is $8$ V, more than its emf.`],
    [false, r`$R$ uses $18$ W.`, r`$2^2\times4=16$ W.`],
    [false, r`To get the most power out of this pair of cells, $R$ should be $2\ \Omega$.`, r`The load must equal the internal resistance of the pair, $0.5\ \Omega$.`]]),
  "phy12-ch04": st("a2-cyc", r`A proton and an alpha particle ($4m$, $2e$) move in circles perpendicular to the same uniform magnetic field.`, [
    [true, r`With equal kinetic energies their circles have equal radii.`, r`$r=\frac{\sqrt{2mK}}{qB}$: $\frac{\sqrt4}2=1$.`],
    [false, r`With equal momenta their circles have equal radii.`, r`$r=\frac p{qB}$: the proton's is twice as large.`],
    [true, r`The alpha particle needs twice as long for one turn.`, r`$T=\frac{2\pi m}{qB}$: $\frac42$.`],
    [false, r`If both start from rest and pass the same potential difference, the radius of the alpha particle is $2$ times as large.`, r`$r=\frac1B\sqrt{\frac{2mV}q}$: $\sqrt{\frac42}=\sqrt2$.`]]),
  "phy12-ch05": st("a2-mgn", "", [
    [false, r`A paramagnetic material warmed from $300$ K to $600$ K has twice the susceptibility.`, r`Curie's law: $\chi\propto\frac1T$, so it halves.`],
    [true, r`A thin bar magnet swings with period $T$ in a uniform field. Cut into two equal shorter magnets, each half swings with period $\dfrac T2$.`, r`Moment $\frac M2$, moment of inertia $\frac I8$: $\sqrt{\frac{1/8}{1/2}}=\frac12$.`],
    [true, r`At the same large distance from a short magnet, the field on its axis is twice the field on its equator.`, r`$\frac{\mu_0}{4\pi}\frac{2M}{r^3}$ and $\frac{\mu_0}{4\pi}\frac M{r^3}$.`],
    [true, r`A diamagnetic material has relative permeability slightly below $1$.`, r`$\mu_r=1+\chi$ with a small negative $\chi$.`]]),
  "phy12-ch07": st("a2-acc", r`A series circuit has $R=30\ \Omega$, $X_L=80\ \Omega$ and $X_C=40\ \Omega$ at the source frequency $\omega$. The source gives $200$ V (rms).`, [
    [true, r`The rms current is $4$ A.`, r`$Z=\sqrt{30^2+40^2}=50\ \Omega$.`],
    [false, r`The average power is $800$ W.`, r`$I^2R=480$ W. $800$ W would need power factor 1; here it is $0.6$.`],
    [true, r`The rms voltage across the inductor is greater than that of the source.`, r`$4\times80=320$ V.`],
    [false, r`The circuit resonates at $\sqrt2\,\omega$.`, r`$\frac{X_L}{X_C}=\omega^2LC=2$, and resonance needs $\omega_0^2LC=1$: $\omega_0=\frac\omega{\sqrt2}$.`]]),
  "phy12-ch08": st("a2-emw", r`A plane electromagnetic wave in vacuum has electric field amplitude $30$ V/m.`, [
    [true, r`Its magnetic field amplitude is $10^{-7}$ T.`, r`$B_0=\frac{E_0}c$.`],
    [true, r`Its average intensity is about $1.2$ W/m².`, r`$\frac12c\epsilon_0E_0^2$.`],
    [true, r`It presses twice as hard on a fully reflecting surface as on a fully absorbing one (both at right angles to it).`, r`Reflection turns the momentum round: $\frac{2I}c$ instead of $\frac Ic$.`],
    [true, r`The electric and magnetic fields carry equal average energy densities.`, r`$\frac{B_0^2}{2\mu_0}=\frac12\epsilon_0E_0^2$, because $c^2=\frac1{\mu_0\epsilon_0}$.`]]),
  "phy12-ch11": st("a2-pho", r`Light of wavelength $248$ nm falls on a metal of work function $2$ eV ($hc=1240$ eV nm).`, [
    [true, r`The fastest electrons have $3$ eV.`, r`$\frac{1240}{248}-2=3$.`],
    [true, r`Light of wavelength above $620$ nm frees no electrons.`, r`$\frac{1240}2=620$ nm.`],
    [false, r`The fastest electrons have a de Broglie wavelength of about $1.23$ nm.`, r`$\frac{1.227}{\sqrt3}=0.71$ nm.`],
    [false, r`With half the intensity the stopping potential is $1.5$ V.`, r`The stopping potential depends on the frequency only: it stays $3$ V.`]]),
  "phy12-ch13": st("a2-nuc", r`A radioactive sample has a half-life of $10$ days.`, [
    [true, r`After $30$ days $12.5\%$ of the nuclei are left.`, r`$\left(\frac12\right)^3$.`],
    [false, r`In the first $5$ days $25\%$ of the nuclei decay.`, r`$1-2^{-1/2}=29\%$; decay is faster at the start.`],
    [true, r`The mean life is about $14.4$ days.`, r`$\frac{10}{\ln2}$.`],
    [false, r`A nucleus that is still there after $20$ days decays in the next $10$ days with probability more than $\dfrac12$.`, r`Nuclei do not age: the probability is exactly $\frac12$ for every 10 days.`]]),
  "phy12-ch14": st("a2-zen", r`A $12$ V source feeds a Zener diode ($V_Z=8$ V) through $250\ \Omega$. A load $R_L$ is in parallel with the diode, which is reverse-biased.`, [
    [false, r`For $R_L=1\ \text{k}\Omega$ the diode uses $128$ mW.`, r`Its current is $16-8=8$ mA, so $64$ mW.`],
    [true, r`For $R_L=1\ \text{k}\Omega$ the diode current is $8$ mA.`, r`$\frac{4\text{ V}}{250\ \Omega}=16$ mA in all; the load takes $8$ mA.`],
    [false, r`For $R_L=400\ \Omega$ the load voltage is $8$ V.`, r`Without the diode: $12\cdot\frac{400}{650}=7.4$ V, too little for breakdown. So it stays $7.4$ V.`],
    [true, r`The load voltage stays at $8$ V only for $R_L\ge500\ \Omega$.`, r`The load may take at most $16$ mA: $\frac8{0.016}$.`]]),

  "che11-ch01": st("a2-mol", r`$10$ g of $\ce{CaCO3}$ ($100$ g/mol) is put into $100$ mL of $1$ M $\ce{HCl}$. The volume of the solution does not change.`, [
    [true, r`$5$ g of $\ce{CaCO3}$ is left at the end.`, r`$\ce{CaCO3 + 2HCl -> CaCl2 + H2O + CO2}$. $0.1$ mol $\ce{HCl}$ uses $0.05$ mol $\ce{CaCO3}$.`],
    [false, r`$4.4$ g of $\ce{CO2}$ forms.`, r`$0.05\times44=2.2$ g.`],
    [false, r`At the end the solution is $1$ M in $\ce{Cl-}$ and $1$ M in $\ce{Ca^2+}$.`, r`$\ce{Cl-}$ stays $1$ M, but $\ce{Ca^2+}$ is $\frac{0.05}{0.1}=0.5$ M.`],
    [true, r`Another $100$ mL of the same acid would just dissolve the rest.`, r`$0.05$ mol $\ce{CaCO3}$ needs $0.1$ mol $\ce{HCl}$.`]]),
  "che11-ch03": st("a2-per", "", [
    [false, r`The second ionisation enthalpy of $\ce{Na}$ is lower than that of $\ce{Mg}$.`, r`$\ce{Na+}$ has a noble-gas shell, so its next electron is very hard to remove.`],
    [false, r`The first ionisation enthalpy of $\ce{N}$ is lower than that of $\ce{O}$.`, r`It is higher: $\ce{N}$ has a half-filled $2p$ level, and $\ce{O}$ has a pair there.`],
    [true, r`$\ce{Al^3+}<\ce{Mg^2+}<\ce{Na+}<\ce{F-}<\ce{O^2-}$ in size.`, r`All have 10 electrons; more protons make the ion smaller.`],
    [true, r`$\ce{Cl}$ gives out more energy than $\ce{F}$ when it takes up an electron.`, r`In the small $\ce{F}$ atom the new electron is pushed away strongly.`]]),
  "che11-ch07": st("a2-red", "", [
    [true, r`In acid, $1$ mol $\ce{MnO4-}$ oxidises $5$ mol $\ce{Fe^2+}$.`, r`$\ce{Mn}$ goes from $+7$ to $+2$.`],
    [true, r`In acid, $1$ mol $\ce{Cr2O7^2-}$ oxidises $6$ mol $\ce{Fe^2+}$.`, r`Two $\ce{Cr}$ go from $+6$ to $+3$.`],
    [false, r`In neutral solution $\ce{MnO4-}$ turns into $\ce{MnO2}$ and takes up $5$ electrons.`, r`$+7$ to $+4$: $3$ electrons.`],
    [false, r`$20$ mL of $0.02$ M $\ce{KMnO4}$ in acid just oxidises $20$ mL of $0.2$ M $\ce{FeSO4}$.`, r`$0.4$ mmol $\ce{MnO4-}$ oxidises $2$ mmol $\ce{Fe^2+}$, but there are $4$ mmol.`]]),
  "che11-ch08": st("a2-goc", "", [
    [true, r`In $\ce{(CH3)3C+}$ nine $\ce{C-H}$ bonds can take part in hyperconjugation.`, r`Three $\ce{CH3}$ groups next to the charged carbon.`],
    [false, r`There are $6$ structural isomers of $\ce{C4H10O}$.`, r`Four alcohols and three ethers: $7$.`],
    [true, r`A compound $\ce{C8H8O}$ has $5$ rings and double bonds in all.`, r`$\frac{2\cdot8+2-8}2=5$.`],
    [true, r`There are $3$ structural isomers of $\ce{C5H12}$.`, r`Pentane, 2-methylbutane, 2,2-dimethylpropane.`]]),
  "che11-ch09": st("a2-hyd", "", [
    [true, r`2-Methylbut-2-ene and $\ce{HBr}$ give mainly a product that is not chiral.`, r`Markovnikov: 2-bromo-2-methylbutane, whose central carbon carries two $\ce{CH3}$.`],
    [true, r`2-Methylbut-2-ene and $\ce{HBr}$ with a peroxide give mainly a product with a chiral carbon.`, r`2-Bromo-3-methylbutane: $\ce{C2}$ carries $\ce{H}$, $\ce{Br}$, $\ce{CH3}$ and $\ce{CH(CH3)2}$.`],
    [false, r`Chlorination of 2-methylbutane gives $3$ monochloro products, not counting stereoisomers.`, r`It has four kinds of carbon that carry $\ce{H}$: $4$ products.`],
    [false, r`Counting stereoisomers, these monochloro products are $5$.`, r`1-Chloro-2-methylbutane and 2-chloro-3-methylbutane are chiral (2 each), the other two are not: $6$.`]]),
  "che12-ch04": st("a2-dbl", "", [
    [true, r`$\ce{Sc^3+}$ and $\ce{Zn^2+}$ are colourless in water.`, r`$d^0$ and $d^{10}$: no $d$–$d$ change is possible.`],
    [true, r`$\ce{Ti^3+}$ has a spin-only moment of about $1.73$ BM.`, r`$d^1$: $\sqrt{1\cdot3}$.`],
    [false, r`$\ce{Cr^2+}$ has a spin-only moment of about $3.87$ BM.`, r`$d^4$, high spin: $\sqrt{4\cdot6}=4.90$.`],
    [true, r`$\ce{Gd^3+}$ has seven unpaired electrons.`, r`$4f^7$.`]]),
  "che12-ch06": st("a2-hal", "", [
    [false, r`In an $S_N2$ reaction with $\ce{OH-}$, (R)-2-bromobutane gives an optically inactive product.`, r`Every molecule is turned over (inversion), so the product is one optically active alcohol.`],
    [true, r`$S_N2$ rates fall in the order $\ce{CH3Br}$, $\ce{C2H5Br}$, $\ce{(CH3)2CHBr}$.`, r`Larger groups block the attack from behind.`],
    [false, r`2-Bromobutane with alcoholic $\ce{KOH}$ can give only two alkenes, counting stereoisomers.`, r`But-1-ene, cis-but-2-ene and trans-but-2-ene: three.`],
    [true, r`A nitro group in the para position makes chlorobenzene react faster with $\ce{OH-}$.`, r`It holds the negative charge of the intermediate.`]]),
  "che12-ch07": st("a2-alc", "", [
    [true, r`With Lucas reagent, 2-methylpropan-2-ol reacts faster than butan-2-ol.`, r`It goes through a tertiary carbocation.`],
    [false, r`Phenol is a stronger acid than 4-nitrophenol.`, r`The nitro group spreads the negative charge: p$K_a$ about $7.1$ against $10$.`],
    [true, r`Butan-2-ol gives a yellow solid with $\ce{I2}$ and $\ce{NaOH}$.`, r`It has the $\ce{CH3CH(OH)}$ group (iodoform test).`],
    [true, r`Methoxybenzene and hot $\ce{HI}$ give phenol and $\ce{CH3I}$.`, r`The bond from oxygen to the ring has double-bond character and does not break.`]]),
  "che12-ch08": st("a2-car", "", [
    [true, r`Benzaldehyde gives the Cannizzaro reaction.`, r`It has no $\alpha$-hydrogen.`],
    [true, r`A mixture of ethanal and propanal with dilute $\ce{NaOH}$ can give four aldols, not counting stereoisomers.`, r`Each can attack and each can be attacked: $2\times2$.`],
    [true, r`Ethanal and propanone both give the iodoform test.`, r`Both have the $\ce{CH3CO}$ group.`],
    [false, r`Propanone adds $\ce{HCN}$ more easily than methanal.`, r`Two $\ce{CH3}$ groups give electrons and block the attack.`]]),
  "che12-ch09": st("a2-ami", "", [
    [true, r`In water the basic strength is $\ce{(C2H5)2NH}>\ce{(C2H5)3N}>\ce{C2H5NH2}$.`, r`The electron-giving groups and the water around the ion act together; p$K_b$ is $3.00,\ 3.25,\ 3.29$.`],
    [false, r`Aniline can be made by the Gabriel synthesis.`, r`Aryl halides do not react with the phthalimide ion by $S_N2$.`],
    [true, r`Aniline is a weaker base than ammonia.`, r`The lone pair is shared with the ring.`],
    [false, r`There are three amines $\ce{C3H9N}$.`, r`Two primary, one secondary, one tertiary: four.`]]),
  "che12-ch10": st("a2-bio", "", [
    [true, r`Glycine, alanine and valine, each used once, can form $6$ different tripeptides.`, r`The order counts: $3!$.`],
    [false, r`Open-chain glucose has $5$ chiral carbons.`, r`$\ce{C2}$ to $\ce{C5}$: four.`],
    [true, r`Glycine (p$K_a$ $2.34$ and $9.60$) has its isoelectric point at about pH $5.97$.`, r`The average of the two values.`],
    [false, r`Sucrose reduces Fehling's solution.`, r`Both anomeric carbons are used in the link between the rings.`]]),
  "che11-x11": st("a2-pb1", "", [
    [true, r`In the vapour of $\ce{AlCl3}$ near its boiling point, each $\ce{Al}$ atom is bonded to four $\ce{Cl}$ atoms.`, r`It is the dimer $\ce{Al2Cl6}$ with two $\ce{Cl}$ bridges.`],
    [true, r`$\ce{B2H6}$ has 12 valence electrons: four ordinary $\ce{B-H}$ bonds and two three-centre bonds.`, r`$4\times2+2\times2=12$.`],
    [false, r`Boric acid $\ce{H3BO3}$ gives three $\ce{H+}$ ions in water.`, r`It is a weak Lewis acid: $\ce{B(OH)3 + H2O <=> [B(OH)4]- + H+}$, one $\ce{H+}$ only.`],
    [true, r`$\ce{PbO2}$ is a stronger oxidising agent than $\ce{SnO2}$.`, r`The inert pair effect makes $+2$ the stable state of $\ce{Pb}$.`]]),
  "che12-x07": st("a2-pb2", "", [
    [true, r`$\ce{XeF4}$ is square planar with two lone pairs on $\ce{Xe}$.`, r`8 valence electrons, 4 used in bonds: two lone pairs on opposite sides.`],
    [false, r`$\ce{HOCl}$ is a stronger acid than $\ce{HClO4}$.`, r`More oxygen atoms spread the charge of the anion, so $\ce{HClO4}$ is far stronger.`],
    [true, r`$\ce{H3PO3}$ is a dibasic acid.`, r`One $\ce{H}$ is bonded to $\ce{P}$; only the two $\ce{OH}$ hydrogens are acidic.`],
    [true, r`$\ce{NH3}$ boils at a higher temperature than $\ce{PH3}$.`, r`$\ce{NH3}$ has hydrogen bonds.`]]),
  "che12-x17": st("a2-prc", "", [
    [false, r`The white solid from $\ce{BaCl2}$ and a sulphate dissolves in dilute $\ce{HCl}$.`, r`$\ce{BaSO4}$ does not dissolve; this separates it from $\ce{BaCO3}$ and $\ce{BaSO3}$.`],
    [true, r`$\ce{H2S}$ in dilute $\ce{HCl}$ precipitates $\ce{Cu^2+}$ but not $\ce{Mn^2+}$.`, r`The acid keeps $[\ce{S^2-}]$ tiny: enough for $\ce{CuS}$ ($K_{sp}\approx10^{-36}$), not for $\ce{MnS}$ ($\approx10^{-13}$).`],
    [true, r`$\ce{AgCl}$ dissolves in aqueous ammonia and $\ce{AgI}$ hardly does.`, r`$\ce{[Ag(NH3)2]+}$ forms, but $K_{sp}$ of $\ce{AgI}$ is about $10^6$ times smaller.`],
    [true, r`In the brown ring test for nitrate, $\ce{Fe^2+}$ first reduces $\ce{NO3-}$ to $\ce{NO}$.`, r`The $\ce{NO}$ then joins $\ce{Fe^2+}$ in the brown $\ce{[Fe(H2O)5(NO)]^2+}$.`]]),
};
