/**
 * NCERT text clean-up for reading (display only; the stored text and all line ids stay as they are).
 *
 * The NCERT PDFs were turned into text line by line, which left page furniture inside sentences and flattened
 * superscripts and subscripts. These rules only REMOVE known page furniture or RE-FORMAT characters that are already
 * there; they never add words. Each rule is narrow on purpose and tested on real lines (ncertClean.test.ts).
 *
 *   page furniture  "Reprint 2026-27", running heads (a chapter title or subject name in capitals) in mid-sentence
 *   powers of ten   "3 × 109" → "3 × 10⁹", "9 × 10–31" → "9 × 10⁻³¹"
 *   units           "m2/s2" → "m²/s²", "m–1" → "m⁻¹", "cm3" → "cm³" (lower-case units only)
 *   formulas        "CO2", "3H2(g)", "C6H12O6" → subscripts, only for real element symbols, never in Physics
 *   kinds of line   (i)/(a) list points, in-text questions ("Can you find out…?"), table-of-contents lines
 */

const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "–": "⁻" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
const sup = (s: string) => [...s].map((c) => SUP[c] ?? c).join("");
const sub = (s: string) => [...s].map((c) => SUB[c] ?? c).join("");

const ELEMENTS = new Set(
  "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu".split(" "),
);

/** A token like CO2, H2O, NH3, C6H12O6, Fe2O3 (optionally with a leading count like 3H2): every symbol a real element. */
function formula(token: string): string | null {
  const m = token.match(/^(\d*)((?:[A-Z][a-z]?\d*)+)$/);
  if (!m || !/\d/.test(m[2])) return null;
  const parts = m[2].match(/[A-Z][a-z]?\d*/g) ?? [];
  if (parts.length < 1 || !parts.every((p) => ELEMENTS.has(p.replace(/\d+$/, "")))) return null;
  // A lone symbol + number ("C2", "B12") is too often a label, not a formula: need 2+ symbols, or H2/O2/N2/Cl2-type.
  if (parts.length === 1 && !/^(H|O|N|Cl|F|Br|I)2$/.test(parts[0])) return null;
  return m[1] + parts.map((p) => p.replace(/\d+$/, (d) => sub(d))).join("");
}

/** "Physics" | "chemistry" | "biology" from a chapter or line id ("phy11-ch03…", "che12-…", "bio11-…"). */
export function subjectOfId(id: string): CleanContext["subject"] {
  return id.startsWith("phy") ? "physics" : id.startsWith("che") ? "chemistry" : "biology";
}

/**
 * Symbols the NCERT PDFs' symbol fonts turned into other characters, put back (only unambiguous ones; tested on real
 * lines): "∆t ® 0" → "∆t → 0", "¾®" → "→", "R¢" → "R′", "9.4 ´103" → "9.4 × 103" (the power is fixed next), "ɵi", "ˆk",
 * "iˆ" → "î", "k̂", the "⊳" margin mark and "•" bullets removed, footnote stars ("mechanics*") removed, "60º" → "60°".
 */
export function fixPdfSymbols(text: string): string {
  return text
    .replace(/\s?¾\s?®\s?/g, " → ")
    .replace(/(?<=\S)\s?®\s?(?=\S)/g, " → ")
    .replace(/\s?⊳\s?/g, " ")
    .replace(/(^|\s)[•·]\s/g, "$1")
    .replace(/¢¢/g, "″")
    .replace(/¢/g, "′")
    .replace(/(\S)\s?´\s?(?=\S)/g, "$1 × ")
    .replace(/[ɵˆ]\s?([ijkn])(?![a-z])/g, "$1\u0302")
    .replace(/(?<![A-Za-z])([ijkn])\s?ˆ/g, "$1\u0302")
    .replace(/(\d)\s?º/g, "$1°")
    .replace(/(?<=[a-z]{3})\*(?=[\s,.;:)]|$)/g, "");
}

const SUPC: Record<string, string> = { ...SUP, "+": "⁺" };
/** Ion charge "2+", "–", "3–" → "²⁺", "⁻", "³⁻". */
const charge = (d: string, sign: string) => [...d].map((c) => SUP[c]).join("") + SUPC[sign === "+" ? "+" : "–"];

/**
 * Ions: "Cu2+" → "Cu²⁺", "OH–" → "OH⁻", "SO42–" → "SO₄²⁻", "NH4+" → "NH₄⁺", "e–" → "e⁻". Only real element symbols,
 * only a sign right after the formula and followed by a space, bracket, punctuation or the end ("CH3– CH2" is a bond).
 */
function ion(token: string, sign: string): string | null {
  const m = token.match(/^(\d*)((?:[A-Z][a-z]?\d*)+)$/);
  if (!m) return null;
  const parts = m[2].match(/[A-Z][a-z]?\d*/g) ?? [];
  if (!parts.every((p) => ELEMENTS.has(p.replace(/\d+$/, "")))) return null;
  const last = parts[parts.length - 1];
  const digits = last.match(/\d+$/)?.[0] ?? "";
  let q = "";
  let body = parts.slice(0, -1);
  if (parts.length === 1) {
    q = digits; // Cu2+, Fe3+, Cl–
    body = [last.replace(/\d+$/, "")];
  } else if (digits.length >= 2) {
    q = digits.slice(-1); // SO42–, PO43–, Cr2O72–
    body.push(last.slice(0, -1));
  } else body.push(last); // NH4+, MnO4–, OH–
  return m[1] + body.map((p) => p.replace(/\d+$/, (d) => sub(d))).join("") + charge(q, sign);
}

const MAX_E: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };
/** "1s22s22p63s1" → "1s²2s²2p⁶3s¹"; null when it does not read as a configuration. */
function config(tok: string): string | null {
  const go = (i: number): string | null => {
    if (i === tok.length) return "";
    const m = tok.slice(i).match(/^([1-7])([spdf])(\d{1,2})/);
    if (!m) return null;
    for (const len of [2, 1]) {
      const e = m[3].slice(0, len);
      if (e.length < len || Number(e) < 1 || Number(e) > MAX_E[m[2]]) continue;
      const rest = go(i + 2 + len);
      if (rest !== null) return m[1] + m[2] + sup(e) + rest;
    }
    return null;
  };
  return go(0);
}

/** Powers of ten, units with powers, chemical formulas and ions (not formulas in Physics, where "C2", "R1" are labels). */
export function formatScience(text: string, subject: CleanContext["subject"]): string {
  let s = fixPdfSymbols(text).normalize("NFC");
  // Powers of ten after ×: "× 109" "×10–31" "× 1014"
  s = s.replace(/×\s?10([–-]?)(\d{1,2})(?![\d.])/g, (_m, sign: string, d: string) => `× 10${sup(sign + d)}`);
  // "(~10–7M)": a negative power of ten is never a range
  s = s.replace(/(?<![\d.])10–(\d{1,2})(?=[A-Za-z\s)]|$)/g, (_m, d: string) => `10${sup("–" + d)}`);
  // Lower-case units with a power: m2 s2 cm3 kg–1 mol–1 (followed by a space, /, ) or end)
  s = s.replace(/(?<![A-Za-z0-9])(m|s|cm|mm|km|kg|g|mol|dm|L|K)([–-]?[1-4])(?=[\s/).,;:]|$)/g, (_m, u: string, p: string) => `${u}${sup(p)}`);
  if (subject !== "physics") {
    s = s.replace(/(?<![\w⁰-⁹])(\d*(?:[A-Z][a-z]?\d*){1,8})([+–])(?=$|[),.;:\]]|\((?:aq|g|l|s)\)|\s+[a-z(])/g, (m, tok: string, sign: string) => ion(tok, sign) ?? m);
    // complexes: "[Zn(NH3)4]2+" → "[Zn(NH₃)₄]²⁺"
    s = s.replace(/\)(\d{1,2})(?=[\]\s),.;]|$)/g, (_m, d: string) => `)${sub(d)}`);
    s = s.replace(/\](\d?)([+–])(?=$|[),.;:\s])/g, (_m, d: string, sign: string) => `]${charge(d, sign)}`);
    // a charge printed apart from its formula: "CO₃ 2–", "NO₃ –", "NH₄ +." (after the subscripts below)
    s = s.replace(/(?<![\w⁰-⁹])(\d*(?:[A-Z][a-z]?\d*){1,8})(?=[\s(),.;:+→⇌–]|$)/g, (tok: string) => formula(tok) ?? tok);
    s = s.replace(/([₀-₉])\s([1-4]?)([+–])(?=$|[),.;:]|\s+[a-z(])/g, (_m, last: string, d: string, sign: string) => last + charge(d, sign));
    // electronic configurations: "1s22s22p6" → "1s²2s²2p⁶"
    s = s.replace(/(?<![\w])(?:[1-7][spdf]\d{1,2})+(?![\w])/g, (tok: string) => config(tok) ?? tok);
    s = s.replace(/(?<=(?:^|[\s(\d]))e–(?=[\s(),.;:]|$)/g, "e⁻");
    s = s.replace(/(?<![\w⁰-⁹])(\d*(?:[A-Z][a-z]?\d*){1,8})(?=[\s(),.;:+→⇌–]|$)/g, (tok: string) => formula(tok) ?? tok);
  }
  return s;
}

const SUBJECT_HEADS = ["BIOLOGY", "PHYSICS", "CHEMISTRY"];

export interface CleanContext {
  /** Every chapter title in the books (any case); their capitalised forms are running heads. */
  chapterTitles: string[];
  subject: "physics" | "chemistry" | "biology";
}

const STOP = new Set("the and of in on to a an is are was for with by from at as or its it this that these those other".split(" "));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Running heads: chapter titles and subject names printed in capitals at the page top, joined into the text. */
function headPattern(ctx: CleanContext): RegExp {
  const heads = [...new Set([...ctx.chapterTitles.map((t) => t.toUpperCase().replace(/\s*\(.*$/, "").trim()), ...SUBJECT_HEADS])]
    .filter((h) => h.length >= 6)
    .sort((a, b) => b.length - a.length)
    .map((h) => esc(h).replace(/\\? /g, "\\s*"));
  return new RegExp(`(?<![A-Za-z])(?:${heads.join("|")})(?![a-z])\\s*`, "g");
}

const cache = new WeakMap<CleanContext, RegExp>();

export function cleanLine(text: string, ctx: CleanContext): string {
  let s = text;
  let heads = cache.get(ctx);
  if (!heads) cache.set(ctx, (heads = headPattern(ctx)));
  s = s.replace(/\s*Reprint\s+20\d\d-\d\d\s*/g, " ");
  // "à" is how the PDF's arrow came out: 5' à3', DNAàRNAàProtein → arrows (only between word characters / primes)
  s = s.replace(/(?<=[\w')’])\s?à\s?(?=[\w'’(])/g, " → ");
  // Running heads only inside a sentence (capitals between lower-case text), never a heading on its own.
  s = s.replace(heads, (m, offset: number, all: string) => {
    const before = all.slice(Math.max(0, offset - 2), offset);
    const after = all.slice(offset + m.length, offset + m.length + 2);
    return /[a-z,;0-9)]\s?$/.test(before) || /^[a-z(]/.test(after) || offset === 0 ? " " : m;
  });
  s = formatScience(s, ctx.subject);
  return s.replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
}

/** Removes the chapter's contents list printed before the first sentence ("CHAPTER 5 … 5.1 The DNA 5.2 …"). */
export function stripContents(text: string, sectionHeadings: string[]): string {
  if (!/^CHAPTER\s+\d+\b/.test(text)) return text;
  const lastHead = [...sectionHeadings].filter((h) => text.includes(h)).sort((a, b) => text.lastIndexOf(b) - text.lastIndexOf(a))[0];
  if (!lastHead) return text;
  return text.slice(text.lastIndexOf(lastHead) + lastHead.length).trim();
}

/**
 * Removes figure captions and figure/margin labels that the PDF extraction joined into a sentence. `phrases` come from
 * the PDF itself (scripts/ncert/furniture.py: text printed smaller than the body). Captions ("Figure 5.1 A
 * Polynucleotide chain") are removed wherever they sit inside a line, except a reference in brackets. Other labels
 * ("Central dogma") are removed only where they break a sentence: at the start of the line or after a lower-case
 * word, AND followed by a capital letter; the same words inside a real sentence stay.
 */
export function removeFurniture(text: string, phrases: string[]): string {
  const M = "\u0000"; // where a caption was taken out
  const pats = phrases.filter((p) => p.length >= 3).map((p) => ({ p, re: esc(p).replace(/\s+/g, "\\s+").replace(/['’]/g, "['’]") }));
  let s = text;
  for (const { p, re } of pats) {
    if (!s.includes(p.split(" ")[0])) continue;
    if (/^(Fig(ure|\.)|Table)\s*\d/.test(p)) s = s.replace(new RegExp(`(?<!\\()\\s*${re}(?![\\w])`, "g"), ` ${M} `);
  }
  // Pieces of the same figure printed in small type right next to a removed caption: the rest of a long caption
  // (matched word by word, its last words may land a little later in the line) and the figure's labels (any order).
  if (s.includes(M)) {
    const small = phrases.filter((p) => !/^(Fig(ure|\.)|Table)\s*\d/.test(p) && /[A-Za-z]{3}/.test(p));
    const labelWords = new Set(small.filter((p) => p.split(" ").length <= 4).flatMap((p) => p.split(" ")).filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase())));
    for (let guard = 0, changed = true; changed && guard < 20; guard++) {
      changed = false;
      for (const p of small) {
        const w = p.split(" ");
        for (let k = w.length; k >= Math.min(2, w.length); k--) {
          const head = esc(w.slice(0, k).join(" ")).replace(/\s+/g, "\\s+");
          const after = new RegExp(`${M}\\s*${head}(?![\\w])`);
          if (after.test(s)) {
            s = s.replace(after, M);
            const rest = w.slice(k).join(" ");
            if (rest && rest.split(" ").length <= 2) s = s.replace(new RegExp(`(?<=[a-z]\\s)${esc(rest)}\\s(?=[a-z])`), "");
            changed = true;
            break;
          }
          const tail = esc(w.slice(w.length - k).join(" ")).replace(/\s+/g, "\\s+");
          const before = new RegExp(`(?<![\\w])${tail}\\s*${M}`);
          if (before.test(s)) {
            s = s.replace(before, M);
            changed = true;
            break;
          }
        }
      }
      // single label words (Flagellum, Spore, Cocci …) right before or after the caption
      const next = s
        .replace(new RegExp(`(?<![\\w])([A-Za-z][\\w-]+)\\s*${M}`, "g"), (m, word: string) => (labelWords.has(word) ? M : m))
        .replace(new RegExp(`${M}\\s*([A-Z][\\w-]+)(?![\\w])`, "g"), (m, word: string) => (labelWords.has(word) ? M : m));
      if (next !== s) {
        s = next;
        changed = true;
      }
    }
  }
  s = s.replace(new RegExp(`\\s*${M}\\s*`, "g"), " ");
  // Labels elsewhere: only where they break a sentence (line start or after a lower-case word, then a capital).
  for (const { p, re } of pats) {
    if (/^(Fig(ure|\.)|Table)\s*\d/.test(p) || !/[A-Za-z]{4}/.test(p) || p.split(" ").length > 8 || !s.includes(p.split(" ")[0])) continue;
    s = s.replace(new RegExp(`(^|(?<=[a-z,;]\\s))${re}\\s+(?=[A-Z])`, "g"), "");
  }
  return s.replace(/\s{2,}/g, " ").trim();
}

/**
 * Re-joins words the PDF letter-spaced ("a h e l i x i s" → "a helix is") using the chapter's own words: runs of 4+
 * single letters are split into the longest known words; a run that cannot be split fully is left as it was.
 */
export function unspace(text: string, vocab: Set<string>): string {
  return text.replace(/\b(?:[A-Za-z] ){3,}[A-Za-z]\b/g, (run) => {
    const letters = run.replace(/ /g, "");
    const lower = letters.toLowerCase();
    const best: (string[] | null)[] = Array(lower.length + 1).fill(null);
    best[0] = [];
    for (let i = 1; i <= lower.length; i++) {
      for (let j = Math.max(0, i - 20); j < i; j++) {
        const w = lower.slice(j, i);
        if (best[j] && (vocab.has(w) || (w.length === 1 && /[ai]/.test(w)))) {
          const cand = [...best[j]!, letters.slice(j, i)];
          if (!best[i] || cand.length < best[i]!.length) best[i] = cand;
        }
      }
    }
    return best[lower.length] ? best[lower.length]!.join(" ") : run;
  });
}

export type LineKind = "text" | "list" | "question" | "toc";

/** What a line is, for layout: a list point, a question to the reader, a contents line, or plain text. */
export function lineKind(text: string): LineKind {
  const t = text.trim();
  if (/^CHAPTER\s+\d+\b/.test(t) && /\d+\.\d+\s+[A-Z]/.test(t)) return "toc";
  if (/^\(?([ivx]{1,4}|[a-h]|\d{1,2})\)\s+\S/.test(t)) return "list";
  if (/\?$/.test(t) && /^(can|could|why|what|how|which|do|does|is|are|find|have|will|would|where|when|compare|think|try|recall|let us)\b/i.test(t)) return "question";
  return "text";
}
