import type { ExamId, SubjectId } from "@/config/neetPattern";
import { MORE_LABS } from "./defs2";
import { circuit, cross, dimer, firstOrder, lens, logistic, photo, projectile, saturation, stringWave, strips } from "./models";

/** Hands-on concepts: what can be moved, what is read off, and three small things to make happen. Original text. */
export type Txt = { en: string; hi: string };
export type Values = Record<string, number>;
export interface Control {
  key: string;
  label: Txt;
  min: number;
  max: number;
  step: number;
  start: number;
  unit?: string;
  /** shown as buttons instead of a slider; value = position in the list */
  choices?: Txt[];
}
export interface LabDef {
  id: string;
  subject: SubjectId;
  chapters: string[];
  title: Txt;
  /** the one idea to see */
  idea: Txt;
  controls: Control[];
  read: (v: Values) => [Txt, string][];
  tasks: { text: Txt; done: (v: Values) => boolean }[];
  moves?: boolean;
}

const T = (en: string, hi: string): Txt => ({ en, hi });
const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d + 1e-9;
const f = (x: number, d = 1) => x.toFixed(d).replace("-", "−");
const pct = (x: number) => `${Math.round(100 * x)}%`;

export const LABS: LabDef[] = [
  {
    id: "projectile",
    subject: "physics",
    chapters: ["phy11-ch03"],
    title: T("Throw a ball", "गेंद फेंकें"),
    idea: T("Range depends on sin 2θ, so it is greatest at 45°, and two angles that add up to 90° land at the same place.", "परास sin 2θ पर निर्भर है, इसलिए 45° पर सबसे ज़्यादा होता है, और जिन दो कोणों का जोड़ 90° है वे एक ही जगह गिरते हैं।"),
    controls: [
      { key: "u", label: T("Speed", "चाल"), min: 10, max: 30, step: 1, start: 20, unit: "m/s" },
      { key: "a", label: T("Angle", "कोण"), min: 10, max: 85, step: 1, start: 30, unit: "°" },
    ],
    read: (v) => {
      const p = projectile(v.u, v.a);
      return [[T("Range", "परास"), `${f(p.range)} m`], [T("Greatest height", "अधिकतम ऊँचाई"), `${f(p.height)} m`], [T("Time in the air", "हवा में समय"), `${f(p.time)} s`]];
    },
    tasks: [
      { text: T("Make the range as large as this speed allows.", "इस चाल से परास जितना हो सके उतना बढ़ाएँ।"), done: (v) => v.a === 45 },
      { text: T("Land where 30° lands, with another angle.", "जहाँ 30° पर गिरती है वहीं किसी और कोण से गिराएँ।"), done: (v) => v.a === 60 },
      { text: T("Make the ball rise higher than it travels.", "गेंद जितनी दूर जाए उससे ऊँची उठाएँ।"), done: (v) => { const p = projectile(v.u, v.a); return p.height > p.range; } },
    ],
  },
  {
    id: "string",
    subject: "physics",
    chapters: ["phy11-ch14"],
    title: T("Standing waves on a string", "डोरी पर अप्रगामी तरंगें"),
    idea: T("Only whole loops fit between fixed ends. Tension changes the wave speed (v = √(T/μ)), not the shape.", "बँधे सिरों के बीच केवल पूरे लूप बनते हैं। तनाव तरंग की चाल बदलता है (v = √(T/μ)), आकार नहीं।"),
    controls: [
      { key: "n", label: T("Loops", "लूप"), min: 1, max: 6, step: 1, start: 2 },
      { key: "T", label: T("Tension", "तनाव"), min: 5, max: 100, step: 5, start: 40, unit: "N" },
    ],
    read: (v) => {
      const s = stringWave(v.n, v.T);
      return [[T("Wave speed", "तरंग की चाल"), `${f(s.speed)} m/s`], [T("Frequency", "आवृत्ति"), `${f(s.frequency)} Hz`], [T("Wavelength (1 m string)", "तरंगदैर्घ्य (1 m डोरी)"), `${f(s.wavelength, 2)} m`]];
    },
    tasks: [
      { text: T("Make 5 points that never move, ends included.", "सिरों सहित 5 ऐसे बिंदु बनाएँ जो कभी नहीं हिलते।"), done: (v) => v.n === 4 },
      { text: T("Get the lowest note this string can play at 25 Hz.", "डोरी का सबसे निचला सुर 25 Hz पर लाएँ।"), done: (v) => v.n === 1 && v.T === 25 },
      { text: T("Reach a wave speed of 100 m/s.", "तरंग की चाल 100 m/s करें।"), done: (v) => v.T === 100 },
    ],
    moves: true,
  },
  {
    id: "circuit",
    subject: "physics",
    chapters: ["phy12-ch03"],
    title: T("Two resistors, one battery", "दो प्रतिरोध, एक बैटरी"),
    idea: T("In series the current is the same everywhere. In parallel the voltage is the same, so the smaller resistor takes more current.", "श्रेणी में धारा हर जगह बराबर है। समांतर में वोल्टता बराबर है, इसलिए छोटा प्रतिरोध ज़्यादा धारा लेता है।"),
    controls: [
      { key: "p", label: T("Connection", "जोड़"), min: 0, max: 1, step: 1, start: 0, choices: [T("Series", "श्रेणी"), T("Parallel", "समांतर")] },
      { key: "a", label: T("R₁", "R₁"), min: 1, max: 12, step: 1, start: 4, unit: "Ω" },
      { key: "b", label: T("R₂", "R₂"), min: 1, max: 12, step: 1, start: 8, unit: "Ω" },
    ],
    read: (v) => {
      const c = circuit(v.a, v.b, v.p === 1);
      return [[T("Total resistance", "कुल प्रतिरोध"), `${f(c.total, 2)} Ω`], [T("Current from the 12 V battery", "12 V बैटरी से धारा"), `${f(c.current, 2)} A`], [T("Through R₁ and R₂", "R₁ और R₂ में"), `${f(c.i1, 2)} A, ${f(c.i2, 2)} A`]];
    },
    tasks: [
      { text: T("In series, draw exactly 3 A from the battery.", "श्रेणी में बैटरी से ठीक 3 A लें।"), done: (v) => v.p === 0 && v.a + v.b === 4 },
      { text: T("Make the total smaller than both resistors.", "कुल प्रतिरोध दोनों प्रतिरोधों से छोटा करें।"), done: (v) => v.p === 1 },
      { text: T("In parallel, send three times as much current through one as through the other.", "समांतर में एक से दूसरे की तीन गुनी धारा भेजें।"), done: (v) => v.p === 1 && (v.a === 3 * v.b || v.b === 3 * v.a) },
    ],
    moves: true,
  },
  {
    id: "lens",
    subject: "physics",
    chapters: ["phy12-ch09"],
    title: T("Image from a lens", "लेंस से प्रतिबिंब"),
    idea: T("For a convex lens everything changes at F and 2F. A concave lens always gives a small, upright, virtual image.", "उत्तल लेंस में F और 2F पर सब बदलता है। अवतल लेंस हमेशा छोटा, सीधा, आभासी प्रतिबिंब देता है।"),
    controls: [
      { key: "c", label: T("Lens", "लेंस"), min: 0, max: 1, step: 1, start: 0, choices: [T("Convex", "उत्तल"), T("Concave", "अवतल")] },
      { key: "f", label: T("Focal length", "फोकस दूरी"), min: 5, max: 20, step: 1, start: 10, unit: "cm" },
      { key: "u", label: T("Object distance", "वस्तु की दूरी"), min: 4, max: 50, step: 1, start: 30, unit: "cm" },
    ],
    read: (v) => {
      const r = lens(v.f, v.u, v.c === 1);
      if (r.v === null || r.m === null) return [[T("Image", "प्रतिबिंब"), "∞"]];
      return [[T("Image distance v", "प्रतिबिंब की दूरी v"), `${f(r.v)} cm`], [T("Size compared with the object", "वस्तु की तुलना में आकार"), `${f(Math.abs(r.m), 2)} ×`], [T("Real (v is positive)", "वास्तविक (v धनात्मक)"), r.v > 0 ? "✓" : "✗"]];
    },
    tasks: [
      { text: T("Get a real image of the same size as the object.", "वस्तु के बराबर आकार का वास्तविक प्रतिबिंब बनाएँ।"), done: (v) => v.c === 0 && v.u === 2 * v.f },
      { text: T("Use it as a magnifying glass: upright and larger.", "आवर्धक की तरह उपयोग करें: सीधा और बड़ा।"), done: (v) => v.c === 0 && v.u < v.f },
      { text: T("With the concave lens, make the image exactly half the size.", "अवतल लेंस से प्रतिबिंब ठीक आधा करें।"), done: (v) => v.c === 1 && v.u === v.f },
    ],
  },
  {
    id: "photoelectric",
    subject: "physics",
    chapters: ["phy12-ch11"],
    title: T("Light that frees electrons", "इलेक्ट्रॉन निकालने वाला प्रकाश"),
    idea: T("Each photon must bring enough energy on its own. Brighter light frees more electrons, never faster ones.", "हर फोटॉन के पास अकेले ही काफ़ी ऊर्जा होनी चाहिए। तेज़ प्रकाश ज़्यादा इलेक्ट्रॉन निकालता है, ज़्यादा तेज़ नहीं।"),
    controls: [
      { key: "l", label: T("Wavelength", "तरंगदैर्घ्य"), min: 200, max: 700, step: 10, start: 400, unit: "nm" },
      { key: "w", label: T("Work function", "कार्य फलन"), min: 2, max: 5, step: 0.1, start: 2.3, unit: "eV" },
      { key: "i", label: T("Brightness", "तीव्रता"), min: 1, max: 10, step: 1, start: 4 },
    ],
    read: (v) => {
      const p = photo(v.l, v.w, v.i);
      return [[T("Energy of one photon (1240/λ)", "एक फोटॉन की ऊर्जा (1240/λ)"), `${f(p.energy, 2)} eV`], [T("Fastest electron", "सबसे तेज़ इलेक्ट्रॉन"), p.free ? `${f(p.kmax, 2)} eV` : "–"], [T("Current (relative)", "धारा (सापेक्ष)"), String(p.current)]];
    },
    tasks: [
      { text: T("Use the brightest light and still free no electron.", "सबसे तेज़ प्रकाश से भी एक भी इलेक्ट्रॉन न निकलने दें।"), done: (v) => v.i === 10 && !photo(v.l, v.w, v.i).free },
      { text: T("Make the stopping potential 1 V (to within 0.05 V).", "निरोधी विभव 1 V करें (0.05 V तक के अंतर से)।"), done: (v) => near(photo(v.l, v.w, v.i).kmax, 1, 0.05) },
      { text: T("Get the largest current with electrons slower than 0.5 eV.", "0.5 eV से धीमे इलेक्ट्रॉनों के साथ सबसे ज़्यादा धारा पाएँ।"), done: (v) => { const p = photo(v.l, v.w, v.i); return v.i === 10 && p.free && p.kmax < 0.5; } },
    ],
    moves: true,
  },
  {
    id: "equilibrium",
    subject: "chemistry",
    chapters: ["che11-ch06"],
    title: T("Squeeze and heat an equilibrium", "साम्य को दबाएँ और गर्म करें"),
    idea: T("N₂O₄ ⇌ 2NO₂ takes in heat. Squeezing pushes it to fewer molecules but K stays the same; only temperature changes K.", "N₂O₄ ⇌ 2NO₂ ऊष्मा लेता है। दबाने पर यह कम अणुओं की ओर जाता है पर K वही रहता है; केवल ताप K बदलता है।"),
    controls: [
      { key: "V", label: T("Volume", "आयतन"), min: 2, max: 40, step: 1, start: 20, unit: "L" },
      { key: "K", label: T("Temperature", "ताप"), min: 280, max: 360, step: 5, start: 300, unit: "K" },
    ],
    read: (v) => {
      const d = dimer(v.V, v.K);
      return [[T("N₂O₄ split", "N₂O₄ टूटा"), pct(d.split)], [T("K", "K"), `${d.kc.toPrecision(2)} mol/L`], [T("N₂O₄ and NO₂", "N₂O₄ और NO₂"), `${f(d.n2o4, 2)}, ${f(d.no2, 2)} mol`]];
    },
    tasks: [
      { text: T("Stay at 300 K and get more than 20% split.", "300 K पर रहते हुए 20% से ज़्यादा तोड़ें।"), done: (v) => v.K === 300 && dimer(v.V, v.K).split > 0.2 },
      { text: T("Split more than 60% in 20 L or less.", "20 L या कम में 60% से ज़्यादा तोड़ें।"), done: (v) => v.V <= 20 && dimer(v.V, v.K).split > 0.6 },
      { text: T("Keep less than 5% split.", "5% से कम टूटने दें।"), done: (v) => dimer(v.V, v.K).split < 0.05 },
    ],
  },
  {
    id: "halflife",
    subject: "chemistry",
    chapters: ["che12-ch03"],
    title: T("Half, half, half again", "आधा, फिर आधा, फिर आधा"),
    idea: T("In a first-order reaction each half-life takes the same time, whatever amount you start with.", "प्रथम कोटि की अभिक्रिया में हर अर्ध-आयु बराबर समय लेती है, शुरू की मात्रा कुछ भी हो।"),
    controls: [
      { key: "s", label: T("Start", "शुरू की मात्रा"), min: 20, max: 100, step: 10, start: 80, unit: "g" },
      { key: "h", label: T("Half-life", "अर्ध-आयु"), min: 1, max: 10, step: 1, start: 5, unit: "min" },
      { key: "t", label: T("Time", "समय"), min: 0, max: 40, step: 1, start: 4, unit: "min" },
    ],
    read: (v) => {
      const d = firstOrder(v.s, v.h, v.t);
      return [[T("Left", "बचा"), `${f(d.amount)} g`], [T("Share left", "बचा हिस्सा"), pct(d.left)], [T("Rate constant k = 0.693/t½", "दर स्थिरांक k = 0.693/t½"), `${f(d.k, 3)} /min`]];
    },
    tasks: [
      { text: T("Stop when exactly one eighth is left.", "जब ठीक आठवाँ भाग बचे तब रुकें।"), done: (v) => v.t === 3 * v.h },
      { text: T("Have a quarter left after 10 minutes.", "10 मिनट बाद चौथाई बचाएँ।"), done: (v) => v.t === 10 && v.h === 5 },
      { text: T("Finish 99% in less than 10 minutes.", "10 मिनट से कम में 99% पूरा करें।"), done: (v) => v.t < 10 && firstOrder(v.s, v.h, v.t).left <= 0.01 },
    ],
  },
  {
    id: "cross",
    subject: "botany",
    chapters: ["bio12-ch04"],
    title: T("Cross two plants", "दो पौधों का संकरण"),
    idea: T("The gene boxes never change; dominance only decides what you see. That is why 1:2:1 can look like 3:1.", "जीन के खाने कभी नहीं बदलते; प्रभाविता केवल तय करती है कि दिखता क्या है। इसीलिए 1:2:1 कभी 3:1 दिखता है।"),
    controls: [
      { key: "p", label: T("Parent 1", "जनक 1"), min: 0, max: 2, step: 1, start: 0, choices: [T("RR", "RR"), T("Rr", "Rr"), T("rr", "rr")] },
      { key: "q", label: T("Parent 2", "जनक 2"), min: 0, max: 2, step: 1, start: 2, choices: [T("RR", "RR"), T("Rr", "Rr"), T("rr", "rr")] },
      { key: "d", label: T("Dominance", "प्रभाविता"), min: 0, max: 1, step: 1, start: 0, choices: [T("Complete", "पूर्ण"), T("Incomplete", "अपूर्ण")] },
    ],
    read: (v) => {
      const c = cross(v.p, v.q);
      const seen: [Txt, string][] = v.d === 1 ? [[T("Red, pink, white", "लाल, गुलाबी, सफ़ेद"), `${pct(c.AA)}, ${pct(c.Aa)}, ${pct(c.aa)}`]] : [[T("Red, white", "लाल, सफ़ेद"), `${pct(c.AA + c.Aa)}, ${pct(c.aa)}`]];
      return [[T("RR, Rr, rr", "RR, Rr, rr"), `${pct(c.AA)}, ${pct(c.Aa)}, ${pct(c.aa)}`], ...seen];
    },
    tasks: [
      { text: T("Get three red plants for every white one.", "हर सफ़ेद पौधे पर तीन लाल पाएँ।"), done: (v) => v.p === 1 && v.q === 1 && v.d === 0 },
      { text: T("See all three colours from one cross.", "एक ही संकरण से तीनों रंग देखें।"), done: (v) => v.p === 1 && v.q === 1 && v.d === 1 },
      { text: T("Do a test cross that proves a red plant is Rr (complete dominance).", "परीक्षण संकरण से साबित करें कि लाल पौधा Rr है (पूर्ण प्रभाविता)।"), done: (v) => v.d === 0 && ((v.p === 1 && v.q === 2) || (v.p === 2 && v.q === 1)) },
    ],
  },
  {
    id: "population",
    subject: "zoology",
    chapters: ["bio12-ch11"],
    title: T("A population with a limit", "सीमा वाली जनसंख्या"),
    idea: T("Growth is fastest when the population is half of the carrying capacity K, and stops at K.", "वृद्धि सबसे तेज़ तब होती है जब जनसंख्या वहन क्षमता K की आधी हो, और K पर रुक जाती है।"),
    controls: [
      { key: "k", label: T("Carrying capacity K", "वहन क्षमता K"), min: 100, max: 1000, step: 100, start: 800 },
      { key: "n", label: T("Start N₀", "शुरू N₀"), min: 20, max: 200, step: 20, start: 20 },
      { key: "r", label: T("Growth rate r", "वृद्धि दर r"), min: 0.1, max: 1, step: 0.1, start: 0.3 },
      { key: "t", label: T("Time", "समय"), min: 0, max: 30, step: 1, start: 4 },
    ],
    read: (v) => {
      const l = logistic(v.n, v.r, v.k, v.t);
      return [[T("Population N", "जनसंख्या N"), String(Math.round(l.n))], [T("N compared with K", "K की तुलना में N"), pct(l.n / v.k)], [T("Growing by", "बढ़ रही है"), `${f(l.growth)} / t`]];
    },
    tasks: [
      { text: T("Stop the clock where growth is fastest (N within 3% of K/2).", "वहाँ रुकें जहाँ वृद्धि सबसे तेज़ है (N, K/2 के 3% के भीतर)।"), done: (v) => near(logistic(v.n, v.r, v.k, v.t).n / v.k, 0.5, 0.015) },
      { text: T("Make a population that does not grow at all.", "ऐसी जनसंख्या बनाएँ जो बिल्कुल न बढ़े।"), done: (v) => v.n === v.k },
      { text: T("Fill 95% of K before time 10, with K at 500 or more.", "K 500 या ज़्यादा रखकर समय 10 से पहले K का 95% भरें।"), done: (v) => v.k >= 500 && v.t < 10 && logistic(v.n, v.r, v.k, v.t).n >= 0.95 * v.k },
    ],
  },
  {
    id: "oxygen",
    subject: "zoology",
    chapters: ["bio11-ch14"],
    title: T("How blood lets go of oxygen", "रक्त ऑक्सीजन कैसे छोड़ता है"),
    idea: T("More CO₂, acid or heat moves the curve to the right: at the same pressure, blood holds less oxygen and gives more to the tissue.", "ज़्यादा CO₂, अम्ल या ताप वक्र को दाईं ओर ले जाता है: उसी दाब पर रक्त कम ऑक्सीजन रखता है और ऊतक को ज़्यादा देता है।"),
    controls: [
      { key: "o", label: T("Oxygen pressure", "ऑक्सीजन दाब"), min: 5, max: 100, step: 5, start: 70, unit: "mm Hg" },
      { key: "p", label: T("Half-full pressure (moves right with CO₂, acid, heat)", "आधा भरने का दाब (CO₂, अम्ल, ताप से दाईं ओर)"), min: 20, max: 40, step: 1, start: 27, unit: "mm Hg" },
    ],
    read: (v) => [[T("Haemoglobin carrying oxygen", "ऑक्सीजन वाला हीमोग्लोबिन"), pct(saturation(v.o, v.p))], [T("Given up since the lungs (100 mm Hg)", "फेफड़ों (100 mm Hg) के बाद छोड़ा"), pct(Math.max(0, saturation(100, v.p) - saturation(v.o, v.p)))]],
    tasks: [
      { text: T("Go to the lungs: load more than 95%.", "फेफड़ों में जाएँ: 95% से ज़्यादा भरें।"), done: (v) => saturation(v.o, v.p) > 0.95 },
      { text: T("Resting tissue is at 40 mm Hg. See what normal blood (27) still holds there.", "आराम करते ऊतक में 40 mm Hg है। देखें वहाँ सामान्य रक्त (27) में कितनी बचती है।"), done: (v) => v.o === 40 && v.p === 27 },
      { text: T("A hard-working muscle at 40 mm Hg needs more: make blood hold less than 60% there.", "40 mm Hg पर मेहनत करती पेशी को ज़्यादा चाहिए: वहाँ रक्त में 60% से कम रखें।"), done: (v) => v.o === 40 && saturation(v.o, v.p) < 0.6 },
    ],
  },
  {
    id: "circle",
    subject: "mathematics",
    chapters: ["mat11-ch03"],
    title: T("Sine and cosine on a circle", "वृत्त पर sin और cos"),
    idea: T("On a circle of radius 1, cos is how far right the point is and sin is how high. Signs follow from that.", "1 त्रिज्या के वृत्त पर cos बताता है बिंदु कितना दाईं ओर है और sin कितना ऊपर। चिह्न इसी से आते हैं।"),
    controls: [{ key: "a", label: T("Angle", "कोण"), min: 0, max: 360, step: 5, start: 30, unit: "°" }],
    read: (v) => {
      const s = Math.sin((v.a * Math.PI) / 180);
      const c = Math.cos((v.a * Math.PI) / 180);
      return [[T("sin", "sin"), f(s, 3).replace("−0.000", "0.000")], [T("cos", "cos"), f(c, 3).replace("−0.000", "0.000")], [T("tan", "tan"), Math.abs(c) < 1e-9 ? "–" : f(s / c, 3).replace("−0.000", "0.000")]];
    },
    tasks: [
      { text: T("Find an angle where sin and cos are equal.", "वह कोण खोजें जहाँ sin और cos बराबर हों।"), done: (v) => v.a === 45 || v.a === 225 },
      { text: T("Get sin = 1/2 with cos negative.", "cos ऋणात्मक रखते हुए sin = 1/2 पाएँ।"), done: (v) => v.a === 150 },
      { text: T("Make tan positive while sin and cos are both negative.", "sin और cos दोनों ऋणात्मक रखते हुए tan धनात्मक करें।"), done: (v) => v.a > 180 && v.a < 270 },
    ],
  },
  {
    id: "area",
    subject: "mathematics",
    chapters: ["mat12-ch07", "mat12-ch08"],
    title: T("Area from thin strips", "पतली पट्टियों से क्षेत्रफल"),
    idea: T("A definite integral is the sum of strips as they become very thin. Here the curve is y = x².", "निश्चित समाकलन पट्टियों का जोड़ है जब वे बहुत पतली हो जाएँ। यहाँ वक्र y = x² है।"),
    controls: [
      { key: "b", label: T("From 0 to", "0 से"), min: 1, max: 3, step: 0.5, start: 3 },
      { key: "n", label: T("Strips", "पट्टियाँ"), min: 1, max: 60, step: 1, start: 4 },
      { key: "m", label: T("Height taken at", "ऊँचाई कहाँ से"), min: 0, max: 2, step: 1, start: 0, choices: [T("Left edge", "बायाँ किनारा"), T("Middle", "बीच"), T("Right edge", "दायाँ किनारा")] },
    ],
    read: (v) => {
      const s = strips(v.b, v.n, v.m);
      return [[T("Sum of strips", "पट्टियों का जोड़"), f(s.sum, 3)], [T("True area b³/3", "सही क्षेत्रफल b³/3"), f(s.exact, 3)], [T("Difference", "अंतर"), `${f((100 * (s.sum - s.exact)) / s.exact, 1)}%`]];
    },
    tasks: [
      { text: T("With left edges, come within 3% of the true area.", "बाएँ किनारे से सही क्षेत्रफल के 3% के भीतर आएँ।"), done: (v) => { const s = strips(v.b, v.n, v.m); return v.m === 0 && near(s.sum / s.exact, 1, 0.03); } },
      { text: T("Make the sum too big.", "जोड़ को ज़रूरत से ज़्यादा करें।"), done: (v) => v.m === 2 },
      { text: T("Reach 1% with 6 strips or fewer.", "6 या कम पट्टियों से 1% के भीतर आएँ।"), done: (v) => { const s = strips(v.b, v.n, v.m); return v.n <= 6 && near(s.sum / s.exact, 1, 0.01); } },
    ],
  },
  ...MORE_LABS,
];

export const labById = (id: string) => LABS.find((l) => l.id === id) ?? null;
export const labsFor = (exam: ExamId) => LABS.filter((l) => (exam === "neet" ? l.subject !== "mathematics" : l.subject !== "botany" && l.subject !== "zoology"));
export const labForChapter = (chapterId: string) => LABS.find((l) => l.chapters.includes(chapterId)) ?? null;
export const startValues = (l: LabDef): Values => Object.fromEntries(l.controls.map((c) => [c.key, c.start]));
