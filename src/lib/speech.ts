/**
 * Text → what a teacher would SAY (pure, tested). The board shows "H₂O → 2H⁺ + ½O₂ (e.g. in light reaction)"; a voice
 * reading those characters sounds like a machine. A good teacher reads symbols as words, spells out abbreviations
 * letter by letter (D N A), reads formulas atom by atom, says "for example" for "e.g.", pauses at brackets and between
 * sentences, and reads numbered steps as steps. The device voice then speaks one sentence at a time.
 */
export type SpeechLang = "en" | "hi";

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
const SUB: Record<string, string> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };

const WORDS: Record<SpeechLang, Record<string, string>> = {
  en: {
    "→": " gives ", "⟶": " gives ", "⇌": " is in equilibrium with ", "⇒": " so ", "←": " from ", "×": " times ", "÷": " divided by ",
    "±": " plus or minus ", "≈": " approximately ", "≃": " approximately ", "∝": " is proportional to ", "≤": " less than or equal to ",
    "≥": " greater than or equal to ", "≠": " not equal to ", "=": " equals ", "<": " less than ", ">": " greater than ", "√": " root ",
    "∞": " infinity ", "°C": " degree Celsius", "°": " degrees", "%": " percent", "½": " half", "¼": " quarter", "¾": " three quarters",
    "Δ": " delta ", "∆": " delta ", "α": " alpha ", "β": " beta ", "γ": " gamma ", "δ": " delta ", "θ": " theta ", "λ": " lambda ",
    "μ": " myoo ", "µ": " micro ", "π": " pie ", "σ": " sigma ", "ω": " omega ", "Ω": " ohm ", "ν": " new ", "ε": " epsilon ", "ρ": " roe ",
    "φ": " fie ", "τ": " taw ", "ψ": " sigh ", "χ": " kai ",
  },
  hi: {
    "→": " से बनता है ", "⟶": " से बनता है ", "⇌": " साम्य में है ", "⇒": " इसलिए ", "←": " से ", "×": " गुणा ", "÷": " भाग ",
    "±": " धन या ऋण ", "≈": " लगभग ", "≃": " लगभग ", "∝": " के समानुपाती है ", "≤": " से कम या बराबर ", "≥": " से अधिक या बराबर ",
    "≠": " बराबर नहीं ", "=": " बराबर ", "<": " से कम ", ">": " से अधिक ", "√": " वर्गमूल ", "∞": " अनंत ", "°C": " डिग्री सेल्सियस",
    "°": " डिग्री", "%": " प्रतिशत", "½": " आधा", "¼": " चौथाई", "¾": " तीन चौथाई",
    "Δ": " डेल्टा ", "∆": " डेल्टा ", "α": " अल्फा ", "β": " बीटा ", "γ": " गामा ", "δ": " डेल्टा ", "θ": " थीटा ", "λ": " लैम्ब्डा ",
    "μ": " म्यू ", "µ": " माइक्रो ", "π": " पाई ", "σ": " सिग्मा ", "ω": " ओमेगा ", "Ω": " ओम ", "ν": " न्यू ", "ε": " एप्सिलॉन ",
    "ρ": " रो ", "φ": " फाई ", "τ": " टाउ ", "ψ": " साई ", "χ": " काई ",
  },
};
const ABBR: Record<SpeechLang, [RegExp, string][]> = {
  en: [
    [/\be\.g\.,?/gi, "for example,"], [/\bi\.e\.,?/gi, "that is,"], [/\betc\./gi, "and so on."], [/\bvs\.?(?=\s)/gi, "versus"],
    [/\bFig(?:s)?\.\s*/g, "Figure "], [/\bEq(?:n)?\.\s*/g, "Equation "], [/\bapprox\./gi, "approximately"], [/\bNo\.\s*(?=\d)/g, "number "],
  ],
  hi: [
    [/\be\.g\.,?/gi, "उदाहरण के लिए,"], [/\bi\.e\.,?/gi, "अर्थात,"], [/\betc\./gi, "आदि।"], [/\bFig(?:s)?\.\s*/g, "चित्र "],
    [/\bEq(?:n)?\.\s*/g, "समीकरण "], [/(?<=\s|^)चित्र\.\s*/g, "चित्र "],
  ],
};
// said as a word, not letter by letter
const SAY_AS_WORD = new Set(["NEET", "NASA", "LASER", "RADAR", "NADP", "NAD", "ATP", "ADP", "AIDS", "UNESCO"]);
const SPELL_FIX: Record<string, string> = { ATP: "A T P", ADP: "A D P", NADP: "N A D P", NAD: "N A D", NEET: "neet" };

/**
 * Words a device voice tries to read as English and gets wrong: Greek letter names written as words ("factor rho"),
 * and a few science words. Written the way they sound.
 */
const SOUNDS: Record<SpeechLang, Record<string, string>> = {
  en: { rho: "roe", Rho: "Roe", mu: "myoo", nu: "new", xi: "ksee", chi: "kai", psi: "sigh", phi: "fie", tau: "taw", pi: "pie", eta: "ayta", zeta: "zayta", theta: "theeta", beta: "beeta" },
  hi: { rho: "रो", mu: "म्यू", nu: "न्यू", xi: "क्साई", chi: "काई", psi: "साई", phi: "फाई", tau: "टाउ", pi: "पाई", eta: "ईटा", zeta: "ज़ीटा", theta: "थीटा", beta: "बीटा", sigma: "सिग्मा", alpha: "अल्फा", gamma: "गामा", delta: "डेल्टा", omega: "ओमेगा" },
};

/**
 * What a bracket means when a teacher reads it: "(hnRNA)" after a name → "also called hnRNA"; a list "(28S, 18S and
 * 5.8S)" → "namely 28S, 18S and 5.8S"; an explanation "(precursor of mRNA)" → "that is, precursor of mRNA"; an
 * example "(e.g. …)" keeps its own words. Never inside a formula like Ca(OH)2.
 */
function brackets(s: string, lang: SpeechLang): string {
  return s.replace(/(^|[^A-Za-z0-9])\(([^()]{1,160})\)(?![A-Za-z0-9₀-₉])/g, (_m, pre: string, inner: string) => {
    const x = inner.trim();
    const say = (en: string, hi: string) => `${pre.trimEnd()}, ${lang === "hi" ? hi : en} ${x},`;
    if (/^(e\.g\.|i\.e\.|for example|such as|see|उदाहरण|जैसे)/i.test(x)) return `${pre.trimEnd()}, ${x},`;
    if (/^[a-h]$|^[ivx]{1,4}$/i.test(x)) return `${pre}${x})`; // list labels (a) (iv): left to the label rule
    if (!/\s/.test(x)) return say("also called", "जिसे यह भी कहते हैं:");
    if (/,|\band\b|\bor\b|और|तथा/.test(x) && x.split(/,|\band\b|और/).length >= 2 && x.split(/\s+/).length <= 12) return say("namely", "यानी");
    return say("that is,", "अर्थात");
  });
}

/** "H2O" / "CO2" / "SO4" read atom by atom: "H 2 O", "C O 2". */
const formula = (t: string) => t.replace(/([A-Z][a-z]?)(\d*)/g, (_m, el: string, n: string) => ` ${el}${n ? ` ${n}` : ""}`).trim();

/** What the teacher says for this text. */
export function speakable(text: string, lang: SpeechLang = "en"): string {
  let s = text
    .replace(/\*\*/g, "")
    .replace(/\s*\[\d{1,2}\]/g, "") // citations
    // units with a negative power: "m s⁻¹" → "m per s", "m s⁻²" → "m per s squared"
    .replace(/\s([a-zA-Z]{1,3})⁻¹/g, lang === "hi" ? " प्रति $1" : " per $1")
    .replace(/\s([a-zA-Z]{1,3})⁻²/g, lang === "hi" ? " प्रति $1 वर्ग" : " per $1 squared")
    .replace(/[⁰¹²³⁴-⁹⁻⁺]+/g, (m) => {
      const v = [...m].map((c) => SUP[c] ?? c).join("");
      const sign = /[+-]$/.test(v) && !/^[-+]?\d+$/.test(v) ? v : null;
      if (sign) return lang === "hi" ? ` ${v.slice(0, -1)}${v.endsWith("+") ? " धन" : " ऋण"} ` : ` ${v.slice(0, -1)} ${v.endsWith("+") ? "plus" : "minus"} `;
      if (v === "2") return lang === "hi" ? " का वर्ग " : " squared ";
      if (v === "3") return lang === "hi" ? " का घन " : " cubed ";
      return lang === "hi" ? ` की घात ${v.replace("-", "ऋण ")} ` : ` to the power ${v.replace("-", "minus ")} `;
    })
    .replace(/[₀-₉]+/g, (m) => [...m].map((c) => SUB[c]).join(""));
  for (const [re, w] of ABBR[lang]) s = s.replace(re, w);
  // numbered steps at the start of a line or after a full stop: "1. Find …" → "Step 1. Find …"
  s = s.replace(/(^|[.\n]\s*)(\d{1,2})\.\s+(?=[A-Za-zऀ-ॿ])/g, (_m, pre: string, n: string) => `${pre}${lang === "hi" ? "चरण" : "Step"} ${n}. `);
  // 5'-end → "5 prime end"; dashes used as breaks become pauses
  s = s.replace(/(\d)['′]\s?-?\s?(end|end\b)/g, lang === "hi" ? "$1 प्राइम सिरे" : "$1 prime $2").replace(/(\d)['′]/g, lang === "hi" ? "$1 प्राइम" : "$1 prime").replace(/\s+[—–]\s+/g, ", ");
  // section numbers "5.5.3" → "5 point 5 point 3" (before decimals)
  s = s.replace(/\b\d+(?:\.\d+){2,}\b/g, (m) => m.split(".").join(lang === "hi" ? " बिंदु " : " point "));
  s = brackets(s, lang);
  // decimals and ranges before symbols are replaced
  s = s.replace(/(\d)\.(\d)/g, lang === "hi" ? "$1 दशमलव $2" : "$1 point $2").replace(/(\d)\s?[–-]\s?(\d)/g, lang === "hi" ? "$1 से $2" : "$1 to $2");
  // Roman numerals are said as numbers: "polymerase II" → "polymerase 2", "Statement I" → "Statement 1"
  const ROMAN: Record<string, string> = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6", VII: "7", VIII: "8", IX: "9", X: "10" };
  s = s.replace(/\b(II|III|IV|VI|VII|VIII|IX)\b/g, (r) => ROMAN[r]);
  s = s.replace(/\b(polymerase|photosystem|Photosystem|Statement|statement|Class|Group|group|Phase|phase|Part|Type|type|Column|List|Assertion|Reason)\s+(I|V|X)\b/g, (_m, w: string, r: string) => `${w} ${ROMAN[r]}`);
  // chemical formulas (two or more element parts, or one with a count): H2O, CO2, C6H12O6, NaCl
  s = s.replace(/\b(?:[A-Z][a-z]?\d*){2,}\b|\b[A-Z][a-z]?\d+\b/g, (t) => (/\d/.test(t) || /^[A-Z][a-z]?[A-Z]/.test(t) ? (SAY_AS_WORD.has(t) ? t : formula(t)) : t));
  // abbreviations: DNA → D N A; mRNA → m R N A; 28S → 28 S
  s = s.replace(/\b([a-z]{0,3})([A-Z]{2,6})s?\b/g, (m, pre: string, caps: string) => (SAY_AS_WORD.has(caps) && !pre ? SPELL_FIX[caps] ?? caps.toLowerCase() : `${[...pre, ...caps].join(" ")}${m.endsWith("s") && !caps.endsWith("S") ? "'s" : ""}`));
  s = s.replace(/(\d)([A-Z])\b/g, "$1 $2");
  // unit symbols said as words after a number or "per"
  const UNIT: Record<string, [string, string]> = { m: ["metre", "मीटर"], s: ["second", "सेकंड"], kg: ["kilogram", "किलोग्राम"], g: ["gram", "ग्राम"], cm: ["centimetre", "सेंटीमीटर"], mm: ["millimetre", "मिलीमीटर"], km: ["kilometre", "किलोमीटर"], mol: ["mole", "मोल"], K: ["kelvin", "केल्विन"], J: ["joule", "जूल"], N: ["newton", "न्यूटन"], W: ["watt", "वाट"], V: ["volt", "वोल्ट"], Hz: ["hertz", "हर्ट्ज़"], L: ["litre", "लीटर"], mL: ["millilitre", "मिलीलीटर"], h: ["hour", "घंटा"], min: ["minute", "मिनट"] };
  const u = (x: string) => UNIT[x]?.[lang === "hi" ? 1 : 0] ?? x;
  s = s.replace(/(\d|per|प्रति)\s*(mL|mol|min|kg|cm|mm|km|Hz|m|s|g|K|J|N|W|V|L|h)\b(?:\s(m|s|kg|mol|K|L)\b)?/g, (_m, pre: string, a: string, b?: string) => `${pre} ${u(a)}${b ? ` ${u(b)}` : ""}`);
  s = s.replace(/\b(rho|Rho|mu|nu|xi|chi|psi|phi|tau|pi|eta|zeta|theta|beta|sigma|alpha|gamma|delta|omega)\b/g, (w) => SOUNDS[lang][w] ?? w);
  for (const [k, w] of Object.entries(WORDS[lang]).sort((a, b) => b[0].length - a[0].length)) s = s.split(k).join(w);
  // brackets and slashes become short pauses; "a/b" is "a per b" for units, else "or"
  // brackets inside a formula are not pauses: Ca(OH)2 → "Ca O H 2"
  s = s.replace(/([A-Za-z])\(([A-Z][A-Za-z0-9 ]*)\)\s?(\d?)/g, (_m, a: string, inner: string, n: string) => `${a} ${inner}${n ? ` ${n}` : ""}`);
  s = s.replace(/\s*\(\s*/g, ", ").replace(/\s*\)\s*/g, ", ").replace(/\b(m|s|kg|g|mol|L|K|J|N|cm)\s*\/\s*(s|m|kg|mol|L|K)\b/g, lang === "hi" ? "$1 प्रति $2" : "$1 per $2").replace(/\s*\/\s*/g, lang === "hi" ? " या " : " or ");
  return s
    .replace(/\s*,\s*(,\s*)+/g, ", ")
    .replace(/,\s*([.!?।])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:!?।])/g, "$1")
    .trim();
}

/** Splits spoken text into sentences, so each is read with its own breath and a pause after it. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।])\s+(?=[A-Z0-9"'(ऀ-ॿ])|\n+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 1);
}
