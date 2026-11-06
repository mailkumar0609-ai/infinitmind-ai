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
  // Powers of ten after ×: "× 109" "×10–31" "× 1014"
  s = s.replace(/×\s?10([–-]?)(\d{1,2})(?![\d.])/g, (_m, sign: string, d: string) => `× 10${sup(sign + d)}`);
  // Lower-case units with a power: m2 s2 cm3 kg–1 mol–1 (followed by a space, /, ) or end)
  s = s.replace(/(?<![A-Za-z])(m|s|cm|mm|km|kg|g|mol|dm|L)([–-]?[1-4])(?=[\s/).,;:]|$)/g, (_m, u: string, p: string) => `${u}${sup(p)}`);
  // Chemical formulas (not in Physics, where "C2", "R1" are labels)
  if (ctx.subject !== "physics") {
    s = s.replace(/(?<![\w⁰-⁹])(\d*(?:[A-Z][a-z]?\d*){1,8})(?=[\s(),.;:+→⇌]|$)/g, (tok: string) => formula(tok) ?? tok);
  }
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
