import type { LabDef, Txt } from "./defs";
import * as m from "./models2";

const T = (en: string, hi: string): Txt => ({ en, hi });
const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d + 1e-9;
const f = (x: number, d = 1) => x.toFixed(d).replace("-", "−").replace(/^−(0(?:\.0+)?)$/, "$1");
const pct = (x: number) => `${Math.round(100 * x)}%`;

/** Second set of hands-on concepts. Original text. */
export const MORE_LABS: LabDef[] = [
  {
    id: "slope",
    subject: "physics",
    chapters: ["phy11-ch04"],
    title: T("Block on a slope", "ढाल पर गुटका"),
    idea: T("Friction only grows as far as it is needed, up to μN. The block slips when tan θ passes μ, and its mass does not matter.", "घर्षण केवल ज़रूरत जितना बढ़ता है, अधिकतम μN तक। जब tan θ, μ से आगे जाता है तब गुटका फिसलता है, और द्रव्यमान से फ़र्क नहीं पड़ता।"),
    controls: [
      { key: "a", label: T("Angle of the slope", "ढाल का कोण"), min: 0, max: 60, step: 1, start: 15, unit: "°" },
      { key: "m", label: T("Friction coefficient μ", "घर्षण गुणांक μ"), min: 0.1, max: 1, step: 0.05, start: 0.5 },
    ],
    read: (v) => {
      const s = m.slope(v.a, v.m);
      return [[T("Pull down the slope, per kg", "ढाल की ओर खिंचाव, प्रति kg"), `${f(s.pull)} N`], [T("Greatest friction, per kg", "अधिकतम घर्षण, प्रति kg"), `${f(s.grip)} N`], [T("Acceleration", "त्वरण"), `${f(s.a)} m/s²`]];
    },
    tasks: [
      { text: T("With μ = 0.5, tilt until it just begins to slip.", "μ = 0.5 रखकर इतना झुकाएँ कि फिसलना बस शुरू हो।"), done: (v) => near(v.m, 0.5, 0.001) && v.a === 27 },
      { text: T("Keep it still on a 40° slope.", "40° की ढाल पर इसे रोके रखें।"), done: (v) => v.a === 40 && !m.slope(v.a, v.m).slides },
      { text: T("Make it speed up by more than 5 m/s².", "त्वरण 5 m/s² से ज़्यादा करें।"), done: (v) => m.slope(v.a, v.m).a > 5 },
    ],
  },
  {
    id: "pendulum",
    subject: "physics",
    chapters: ["phy11-ch13"],
    title: T("A swinging pendulum", "झूलता लोलक"),
    idea: T("The time of a small swing depends on length and gravity only: T = 2π√(L/g). To double the time, make it four times as long.", "छोटे दोलन का समय केवल लंबाई और गुरुत्व पर निर्भर है: T = 2π√(L/g)। समय दोगुना करने के लिए लंबाई चार गुना करें।"),
    controls: [
      { key: "l", label: T("Length", "लंबाई"), min: 0.1, max: 2, step: 0.1, start: 0.5, unit: "m" },
      { key: "k", label: T("Mass of the bob", "गोलक का द्रव्यमान"), min: 100, max: 1000, step: 100, start: 200, unit: "g" },
      { key: "g", label: T("Where", "कहाँ"), min: 0, max: 2, step: 1, start: 1, choices: [T("Moon", "चंद्रमा"), T("Earth", "पृथ्वी"), T("Jupiter", "बृहस्पति")] },
    ],
    read: (v) => [[T("Time of one swing", "एक दोलन का समय"), `${f(m.pendulum(v.l, m.PLACES[v.g]), 2)} s`], [T("g here", "यहाँ g"), `${m.PLACES[v.g]} m/s²`]],
    tasks: [
      { text: T("On Earth, double the time of the 0.5 m pendulum.", "पृथ्वी पर 0.5 m वाले लोलक का समय दोगुना करें।"), done: (v) => v.g === 1 && v.l === 2 },
      { text: T("Make a clock pendulum on Earth: 2 seconds for one swing.", "पृथ्वी पर घड़ी का लोलक बनाएँ: एक दोलन में 2 सेकंड।"), done: (v) => v.g === 1 && near(m.pendulum(v.l, 9.8), 2, 0.02) },
      { text: T("Five times the mass, the same time. Try 1000 g at 0.5 m on Earth.", "पाँच गुना द्रव्यमान, वही समय। पृथ्वी पर 0.5 m और 1000 g आज़माएँ।"), done: (v) => v.g === 1 && near(v.l, 0.5, 0.001) && v.k === 1000 },
    ],
    moves: true,
  },
  {
    id: "orbit",
    subject: "physics",
    chapters: ["phy11-ch07"],
    title: T("Satellites: higher is slower", "उपग्रह: जितना ऊँचा उतना धीमा"),
    idea: T("v = √(GM/r), so a higher satellite moves slower and also has a longer way to go. T² grows as r³.", "v = √(GM/r), इसलिए ऊँचा उपग्रह धीमा चलता है और उसका रास्ता भी लंबा होता है। T², r³ के साथ बढ़ता है।"),
    controls: [{ key: "h", label: T("Height above the ground", "ज़मीन से ऊँचाई"), min: 200, max: 40000, step: 200, start: 8000, unit: "km" }],
    read: (v) => {
      const o = m.orbit(v.h);
      return [[T("Speed", "चाल"), `${f(o.speed, 2)} km/s`], [T("Time for one round", "एक चक्कर का समय"), `${f(o.hours, 2)} h`]];
    },
    tasks: [
      { text: T("Go round in less than 90 minutes.", "90 मिनट से कम में चक्कर लगाएँ।"), done: (v) => m.orbit(v.h).hours < 1.5 },
      { text: T("Stay above one place on the equator: one round in about 23.9 h.", "भूमध्य रेखा पर एक ही जगह के ऊपर रहें: एक चक्कर लगभग 23.9 h में।"), done: (v) => near(m.orbit(v.h).hours, 23.93, 0.06) },
      { text: T("Halve the speed of a satellite close to the ground (7.9 km/s).", "ज़मीन के पास के उपग्रह की चाल (7.9 km/s) आधी करें।"), done: (v) => near(m.orbit(v.h).speed, 3.95, 0.03) },
    ],
    moves: true,
  },
  {
    id: "capacitor",
    subject: "physics",
    chapters: ["phy12-ch02"],
    title: T("Plates that store charge", "आवेश जमा करने वाली प्लेटें"),
    idea: T("C = Kε₀A/d. With the battery connected the voltage stays 100 V, so more capacitance means more charge.", "C = Kε₀A/d। बैटरी जुड़ी रहे तो वोल्टता 100 V ही रहती है, इसलिए ज़्यादा धारिता का मतलब ज़्यादा आवेश।"),
    controls: [
      { key: "a", label: T("Plate area", "प्लेट का क्षेत्रफल"), min: 10, max: 100, step: 10, start: 50, unit: "cm²" },
      { key: "d", label: T("Gap", "बीच की दूरी"), min: 0.5, max: 5, step: 0.5, start: 2, unit: "mm" },
      { key: "k", label: T("Filled with", "बीच में"), min: 0, max: 2, step: 1, start: 0, choices: [T("Air, K = 1", "हवा, K = 1"), T("Paper, K = 3.5", "काग़ज़, K = 3.5"), T("Glass, K = 6", "काँच, K = 6")] },
    ],
    read: (v) => {
      const c = m.capacitor(v.a, v.d, m.MATERIALS[v.k]);
      return [[T("Capacitance", "धारिता"), `${f(c.pF)} pF`], [T("Charge at 100 V", "100 V पर आवेश"), `${f(c.nC, 2)} nC`], [T("Field between the plates", "प्लेटों के बीच क्षेत्र"), `${f(c.field)} kV/m`]];
    },
    tasks: [
      { text: T("Double the capacitance by moving the plates only.", "सिर्फ़ प्लेटें खिसकाकर धारिता दोगुनी करें।"), done: (v) => v.a === 50 && v.k === 0 && v.d === 1 },
      { text: T("Keep the field at 50 kV/m and store more than 3 times the charge.", "क्षेत्र 50 kV/m ही रखें और 3 गुना से ज़्यादा आवेश जमा करें।"), done: (v) => v.d === 2 && m.capacitor(v.a, v.d, m.MATERIALS[v.k]).pF > 3 * m.capacitor(50, 2, 1).pF },
      { text: T("Build the largest capacitor you can here.", "यहाँ सबसे बड़ी धारिता वाला संधारित्र बनाएँ।"), done: (v) => v.a === 100 && v.d === 0.5 && v.k === 2 },
    ],
  },
  {
    id: "magnetic",
    subject: "physics",
    chapters: ["phy12-ch04"],
    title: T("A proton in a magnetic field", "चुंबकीय क्षेत्र में प्रोटॉन"),
    idea: T("The force is always sideways, so the path is a circle with r = mv/qB. The time for one round does not depend on speed.", "बल हमेशा गति के लंबवत होता है, इसलिए रास्ता r = mv/qB का वृत्त है। एक चक्कर का समय चाल पर निर्भर नहीं करता।"),
    controls: [
      { key: "v", label: T("Speed", "चाल"), min: 1, max: 5, step: 0.5, start: 2, unit: "× 10⁶ m/s" },
      { key: "b", label: T("Field", "क्षेत्र"), min: 0.4, max: 1.2, step: 0.1, start: 0.6, unit: "T" },
    ],
    read: (v) => {
      const p = m.proton(v.v, v.b);
      return [[T("Radius", "त्रिज्या"), `${f(p.radius)} cm`], [T("Time for one round", "एक चक्कर का समय"), `${f(p.round, 3)} µs`]];
    },
    tasks: [
      { text: T("Halve the radius with the field alone.", "सिर्फ़ क्षेत्र बदलकर त्रिज्या आधी करें।"), done: (v) => v.v === 2 && near(v.b, 1.2, 0.001) },
      { text: T("Make the circle twice as large while the time for one round stays the same.", "एक चक्कर का समय वही रखते हुए वृत्त दोगुना बड़ा करें।"), done: (v) => v.v === 4 && near(v.b, 0.6, 0.001) },
      { text: T("Bring one round below 0.06 µs.", "एक चक्कर का समय 0.06 µs से कम करें।"), done: (v) => m.proton(v.v, v.b).round < 0.06 },
    ],
    moves: true,
  },
  {
    id: "gas",
    subject: "physics",
    chapters: ["phy11-ch12"],
    title: T("Gas under a piston", "पिस्टन के नीचे गैस"),
    idea: T("Pressure is molecules hitting the walls. Less room or faster molecules both mean more hits: PV = nRT.", "दाब यानी दीवारों से टकराते अणु। कम जगह या तेज़ अणु, दोनों से टक्करें बढ़ती हैं: PV = nRT।"),
    controls: [
      { key: "V", label: T("Volume", "आयतन"), min: 10, max: 50, step: 5, start: 20, unit: "L" },
      { key: "T", label: T("Temperature", "ताप"), min: 200, max: 600, step: 50, start: 300, unit: "K" },
    ],
    read: (v) => [[T("Pressure of 1 mol", "1 mol का दाब"), `${f(m.gas(v.V, v.T), 2)} bar`], [T("Average energy of a molecule", "अणु की औसत ऊर्जा"), `${f((1.5 * 1.38 * v.T) / 100, 2)} × 10⁻²¹ J`]],
    tasks: [
      { text: T("Double the pressure at 300 K.", "300 K पर दाब दोगुना करें।"), done: (v) => v.T === 300 && v.V === 10 },
      { text: T("Double the pressure without moving the piston.", "पिस्टन हिलाए बिना दाब दोगुना करें।"), done: (v) => v.V === 20 && v.T === 600 },
      { text: T("Twice the volume, the same pressure as at the start.", "आयतन दोगुना, पर दाब शुरुआत जितना।"), done: (v) => v.V === 40 && v.T === 600 },
    ],
    moves: true,
  },
  {
    id: "bohr",
    subject: "physics",
    chapters: ["phy12-ch12", "che11-ch02"],
    title: T("Light from a hydrogen atom", "हाइड्रोजन परमाणु से प्रकाश"),
    idea: T("Levels are at −13.6/n² eV. The light carries away exactly the gap between two levels, so only certain colours appear.", "स्तर −13.6/n² eV पर होते हैं। प्रकाश ठीक दो स्तरों का अंतर ले जाता है, इसलिए कुछ ही रंग दिखते हैं।"),
    controls: [
      { key: "u", label: T("Electron falls from n =", "इलेक्ट्रॉन गिरता है n ="), min: 2, max: 6, step: 1, start: 5 },
      { key: "l", label: T("to n =", "से n ="), min: 1, max: 5, step: 1, start: 1 },
    ],
    read: (v) => {
      const b = m.bohr(v.u, v.l);
      return [[T("Energy of the light", "प्रकाश की ऊर्जा"), b ? `${f(b.ev, 2)} eV` : "–"], [T("Wavelength", "तरंगदैर्घ्य"), b ? `${f(b.nm, 0)} nm` : "–"]];
    },
    tasks: [
      { text: T("Make the red line of hydrogen (about 656 nm).", "हाइड्रोजन की लाल रेखा बनाएँ (लगभग 656 nm)।"), done: (v) => v.u === 3 && v.l === 2 },
      { text: T("Make the Lyman line with the longest wavelength.", "लाइमन श्रेणी की सबसे लंबी तरंगदैर्घ्य वाली रेखा बनाएँ।"), done: (v) => v.u === 2 && v.l === 1 },
      { text: T("Make the light with the least energy possible here.", "यहाँ सबसे कम ऊर्जा वाला प्रकाश बनाएँ।"), done: (v) => v.u === 6 && v.l === 5 },
    ],
  },
  {
    id: "titration",
    subject: "chemistry",
    chapters: ["che11-ch06"],
    title: T("Adding base to an acid", "अम्ल में क्षार मिलाना"),
    idea: T("The pH jumps near equal amounts. With a weak acid it ends above 7 there, and half-way there pH = pKa.", "बराबर मात्रा के पास pH उछलता है। दुर्बल अम्ल में वहाँ pH 7 से ऊपर होता है, और आधे रास्ते पर pH = pKa।"),
    controls: [
      { key: "v", label: T("0.1 M NaOH added to 25 mL of 0.1 M acid", "25 mL 0.1 M अम्ल में मिलाया 0.1 M NaOH"), min: 0, max: 50, step: 0.5, start: 5, unit: "mL" },
      { key: "w", label: T("Acid", "अम्ल"), min: 0, max: 1, step: 1, start: 0, choices: [T("Strong (HCl)", "प्रबल (HCl)"), T("Weak (CH₃COOH)", "दुर्बल (CH₃COOH)")] },
    ],
    read: (v) => [[T("pH", "pH"), f(m.titration(v.v, v.w === 1), 2)], [T("Base added, of what the acid needs", "ज़रूरत का कितना क्षार मिला"), pct(v.v / 25)]],
    tasks: [
      { text: T("Bring the strong acid to exactly pH 7.", "प्रबल अम्ल को ठीक pH 7 पर लाएँ।"), done: (v) => v.w === 0 && v.v === 25 },
      { text: T("Find the point where the weak acid has pH = pKa (4.74).", "वह बिंदु खोजें जहाँ दुर्बल अम्ल का pH = pKa (4.74) हो।"), done: (v) => v.w === 1 && v.v === 12.5 },
      { text: T("Neutralise the weak acid exactly and read the pH: it is not 7.", "दुर्बल अम्ल को ठीक-ठीक उदासीन करें और pH पढ़ें: यह 7 नहीं है।"), done: (v) => v.w === 1 && v.v === 25 },
    ],
  },
  {
    id: "barrier",
    subject: "chemistry",
    chapters: ["che12-ch03"],
    title: T("Over the energy barrier", "ऊर्जा की दीवार के पार"),
    idea: T("k = A e^(−Ea/RT). A lower barrier (catalyst) or a higher temperature lets many more molecules across.", "k = A e^(−Ea/RT)। नीची दीवार (उत्प्रेरक) या ऊँचा ताप, दोनों से बहुत ज़्यादा अणु पार जाते हैं।"),
    controls: [
      { key: "e", label: T("Barrier Ea", "दीवार Ea"), min: 30, max: 100, step: 5, start: 50, unit: "kJ/mol" },
      { key: "t", label: T("Temperature", "ताप"), min: 280, max: 360, step: 5, start: 300, unit: "K" },
    ],
    read: (v) => {
      const k = m.arrhenius(v.e, v.t);
      return [[T("Speed compared with the start", "शुरुआत से तुलना में गति"), k >= 100 ? `${Math.round(k)} ×` : k >= 0.01 ? `${f(k, 2)} ×` : `1/${Math.round(1 / k)}`]];
    },
    tasks: [
      { text: T("Warm it by 10 K only. How much faster is it?", "सिर्फ़ 10 K गर्म करें। कितनी तेज़ हुई?"), done: (v) => v.e === 50 && v.t === 310 },
      { text: T("At 300 K, use a catalyst to make it more than 300 times faster.", "300 K पर उत्प्रेरक से इसे 300 गुना से ज़्यादा तेज़ करें।"), done: (v) => v.t === 300 && m.arrhenius(v.e, v.t) > 300 },
      { text: T("At 300 K, make it more than 100 times slower.", "300 K पर इसे 100 गुना से ज़्यादा धीमा करें।"), done: (v) => v.t === 300 && m.arrhenius(v.e, v.t) < 0.01 },
    ],
  },
  {
    id: "cell",
    subject: "chemistry",
    chapters: ["che12-ch02"],
    title: T("Voltage of a zinc–copper cell", "ज़िंक–कॉपर सेल की वोल्टता"),
    idea: T("E = E° − (0.0592/2) log([Zn²⁺]/[Cu²⁺]) at 298 K. Only the ratio counts, and it changes the voltage very little.", "298 K पर E = E° − (0.0592/2) log([Zn²⁺]/[Cu²⁺])। सिर्फ़ अनुपात मायने रखता है, और वोल्टता बहुत कम बदलती है।"),
    controls: [
      { key: "z", label: T("Zn²⁺ = 10 to the power", "Zn²⁺ = 10 की घात"), min: -4, max: 0, step: 1, start: -1, unit: "M" },
      { key: "c", label: T("Cu²⁺ = 10 to the power", "Cu²⁺ = 10 की घात"), min: -4, max: 0, step: 1, start: -2, unit: "M" },
    ],
    read: (v) => [[T("Cell voltage", "सेल की वोल्टता"), `${f(m.daniell(v.z, v.c), 3)} V`], [T("[Zn²⁺] ÷ [Cu²⁺]", "[Zn²⁺] ÷ [Cu²⁺]"), `10^${f(v.z - v.c, 0)}`]],
    tasks: [
      { text: T("Get exactly E° = 1.100 V, without 1 M solutions.", "1 M घोल के बिना ठीक E° = 1.100 V पाएँ।"), done: (v) => v.z === v.c && v.z < 0 },
      { text: T("Get the highest voltage.", "सबसे ज़्यादा वोल्टता पाएँ।"), done: (v) => v.z === -4 && v.c === 0 },
      { text: T("Bring it below 1.00 V.", "इसे 1.00 V से नीचे लाएँ।"), done: (v) => m.daniell(v.z, v.c) < 1 },
    ],
  },
  {
    id: "leaf",
    subject: "botany",
    chapters: ["bio11-ch11"],
    title: T("What holds a leaf back", "पत्ती को क्या रोक रहा है"),
    idea: T("The scarcest thing sets the rate (Blackman's law of limiting factors). More of anything else does not help.", "जो सबसे कम है वही दर तय करता है (ब्लैकमैन का सीमाकारी कारक नियम)। बाकी कुछ भी बढ़ाने से फ़ायदा नहीं।"),
    controls: [
      { key: "l", label: T("Light, of what the leaf can use", "प्रकाश, पत्ती की क्षमता का"), min: 0, max: 100, step: 5, start: 20, unit: "%" },
      { key: "c", label: T("CO₂, of what the leaf can use", "CO₂, पत्ती की क्षमता का"), min: 10, max: 100, step: 5, start: 40, unit: "%" },
    ],
    read: (v) => {
      const r = m.leaf(v.l, v.c);
      const name = { light: T("light", "प्रकाश"), co2: T("CO₂", "CO₂"), both: T("both equally", "दोनों बराबर") }[r.limit as "light" | "co2" | "both"];
      return [[T("Photosynthesis", "प्रकाश-संश्लेषण"), `${r.rate}%`], [T(`Held back by: ${name.en}`, `रोकने वाला: ${name.hi}`), ""]];
    },
    tasks: [
      { text: T("Keep CO₂ at 40% and give just enough light: the point where more light stops helping.", "CO₂ 40% रखें और बस ज़रूरत भर प्रकाश दें: जहाँ से और प्रकाश बेकार है।"), done: (v) => v.c === 40 && v.l === 40 },
      { text: T("Full light, yet the rate stays at 30%.", "पूरा प्रकाश, फिर भी दर 30% पर रुकी रहे।"), done: (v) => v.l === 100 && v.c === 30 },
      { text: T("Bring the rate above 75%.", "दर 75% से ऊपर ले जाएँ।"), done: (v) => m.leaf(v.l, v.c).rate > 75 },
    ],
  },
  {
    id: "genepool",
    subject: "zoology",
    chapters: ["bio12-ch06"],
    title: T("Genes in a population", "आबादी में जीन"),
    idea: T("With nothing acting on it, p² + 2pq + q² = 1. A rare recessive gene hides almost entirely in carriers.", "कोई बल न लगे तो p² + 2pq + q² = 1। दुर्लभ अप्रभावी जीन लगभग पूरा वाहकों में छिपा रहता है।"),
    controls: [{ key: "q", label: T("Share of the recessive allele, q", "अप्रभावी एलील का हिस्सा, q"), min: 0.05, max: 0.95, step: 0.05, start: 0.2 }],
    read: (v) => {
      const h = m.hardy(v.q);
      return [[T("AA (p²)", "AA (p²)"), `${f(100 * h.AA)}%`], [T("Aa, carriers (2pq)", "Aa, वाहक (2pq)"), `${f(100 * h.Aa)}%`], [T("aa, show it (q²)", "aa, लक्षण दिखता है (q²)"), `${f(100 * h.aa)}%`]];
    },
    tasks: [
      { text: T("Have as many carriers as possible.", "ज़्यादा से ज़्यादा वाहक बनाएँ।"), done: (v) => near(v.q, 0.5, 0.001) },
      { text: T("1 in 100 shows the recessive trait. What is q?", "100 में 1 में अप्रभावी लक्षण दिखे। q कितना है?"), done: (v) => near(v.q, 0.1, 0.001) },
      { text: T("Make more than half show the recessive trait.", "आधे से ज़्यादा में अप्रभावी लक्षण दिखे।"), done: (v) => v.q ** 2 > 0.5 },
    ],
  },
  {
    id: "dna",
    subject: "botany",
    chapters: ["bio12-ch05"],
    title: T("Pairs in a DNA ladder", "DNA की सीढ़ी में जोड़े"),
    idea: T("A pairs with T (2 hydrogen bonds), G with C (3). So one percentage gives all four, and more G–C makes DNA harder to open.", "A, T से जुड़ता है (2 हाइड्रोजन आबंध), G, C से (3)। इसलिए एक प्रतिशत से चारों मिल जाते हैं, और ज़्यादा G–C से DNA खोलना कठिन होता है।"),
    controls: [{ key: "a", label: T("Adenine", "एडेनीन"), min: 10, max: 40, step: 1, start: 35, unit: "%" }],
    read: (v) => {
      const d = m.dna(v.a);
      return [[T("Thymine", "थायमीन"), `${d.t}%`], [T("Guanine and cytosine, each", "ग्वानीन और साइटोसीन, हरेक"), `${d.g}%`], [T("Hydrogen bonds in 100 pairs", "100 जोड़ों में हाइड्रोजन आबंध"), `${d.bonds}`]];
    },
    tasks: [
      { text: T("Make DNA with 30% cytosine.", "30% साइटोसीन वाला DNA बनाएँ।"), done: (v) => v.a === 20 },
      { text: T("Make all four bases equal.", "चारों क्षार बराबर करें।"), done: (v) => v.a === 25 },
      { text: T("Make the DNA that is hardest to open.", "वह DNA बनाएँ जिसे खोलना सबसे कठिन हो।"), done: (v) => v.a === 10 },
    ],
  },
  {
    id: "quadratic",
    subject: "mathematics",
    chapters: ["mat11-ch04"],
    title: T("Where a parabola meets the axis", "परवलय अक्ष को कहाँ काटता है"),
    idea: T("The sign of b² − 4ac says how often y = ax² + bx + c meets the x-axis: twice, once or never.", "b² − 4ac का चिह्न बताता है कि y = ax² + bx + c, x-अक्ष से कितनी बार मिलता है: दो बार, एक बार या कभी नहीं।"),
    controls: [
      { key: "a", label: T("a", "a"), min: 0.5, max: 2, step: 0.5, start: 1 },
      { key: "b", label: T("b", "b"), min: -4, max: 4, step: 1, start: 0 },
      { key: "c", label: T("c", "c"), min: -4, max: 4, step: 1, start: 1 },
    ],
    read: (v) => {
      const q = m.quadratic(v.a, v.b, v.c);
      return [[T("b² − 4ac", "b² − 4ac"), f(q.d)], [T("Real roots", "वास्तविक मूल"), q.roots.length ? [...new Set(q.roots.map((x) => f(x, 2)))].join(", ") : "–"]];
    },
    tasks: [
      { text: T("Let the curve just touch the axis.", "वक्र को अक्ष से बस छूने दें।"), done: (v) => m.quadratic(v.a, v.b, v.c).d === 0 },
      { text: T("One root positive, one negative.", "एक मूल धनात्मक, एक ऋणात्मक।"), done: (v) => v.c < 0 },
      { text: T("Two different roots, both positive.", "दो अलग मूल, दोनों धनात्मक।"), done: (v) => m.quadratic(v.a, v.b, v.c).d > 0 && v.b < 0 && v.c > 0 },
    ],
  },
  {
    id: "tangent",
    subject: "mathematics",
    chapters: ["mat11-ch12", "mat12-ch06"],
    title: T("From chord to tangent", "जीवा से स्पर्शरेखा तक"),
    idea: T("The derivative is the slope of the chord as its second point slides into the first. Here y = x³/3 − x.", "अवकलज जीवा की ढाल है जब उसका दूसरा बिंदु पहले से जा मिले। यहाँ y = x³/3 − x है।"),
    controls: [
      { key: "x", label: T("Point x", "बिंदु x"), min: -2, max: 2, step: 0.25, start: 0.5 },
      { key: "h", label: T("Gap h to the second point", "दूसरे बिंदु तक दूरी h"), min: 0.05, max: 1, step: 0.05, start: 1 },
    ],
    read: (v) => [[T("Slope of the chord", "जीवा की ढाल"), f(m.chord(v.x, v.h), 3)], [T("Slope of the tangent, x² − 1", "स्पर्शरेखा की ढाल, x² − 1"), f(v.x ** 2 - 1, 3)]],
    tasks: [
      { text: T("At x = 0.5, bring the chord within 0.05 of the tangent's slope.", "x = 0.5 पर जीवा की ढाल को स्पर्शरेखा की ढाल के 0.05 के भीतर लाएँ।"), done: (v) => v.x === 0.5 && near(m.chord(v.x, v.h), v.x ** 2 - 1, 0.05) },
      { text: T("Find a point where the tangent is flat.", "वह बिंदु खोजें जहाँ स्पर्शरेखा समतल हो।"), done: (v) => Math.abs(v.x) === 1 },
      { text: T("Find the point where the curve falls fastest.", "वह बिंदु खोजें जहाँ वक्र सबसे तेज़ी से गिरता है।"), done: (v) => v.x === 0 },
    ],
  },
];
