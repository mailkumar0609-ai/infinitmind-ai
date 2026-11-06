/**
 * Numbered NCERT equations shown as images cut from the page (scripts/ncert/equations.py → public/ncert-eq/,
 * data/processed/ncert_equations.json). A line keeps its words; only the flattened equation right before its number
 * "(12.6)" is swapped for a marker the reader turns into the image. A reference like "Eq. (12.3)" is never touched:
 * the swap happens only when the text before the number matches what the PDF holds for that equation.
 */
export interface EqInfo {
  text: string;
  w: number;
  h: number;
}

export const EQ_MARK = "⁣";
/** Marker carrying what the reader needs: image path part and natural width. */
export const eqToken = (tag: string, chapter = "", w = 0) => `${EQ_MARK}eq:${chapter}|${tag}|${w}${EQ_MARK}`;

/** The text with whitespace removed, plus where each kept character sits in the original. */
function squeeze(s: string): { c: string; at: number[] } {
  const at: number[] = [];
  let c = "";
  for (let i = 0; i < s.length; i++) {
    if (!/\s/.test(s[i])) {
      c += s[i];
      at.push(i);
    }
  }
  return { c, at };
}

export function placeEquations(text: string, eqs: Record<string, EqInfo> | undefined, chapter = ""): string {
  if (!eqs) return text;
  let s = text;
  for (const m of [...text.matchAll(/\((\d{1,2}\.\d{1,3}[a-z]?)\)/g)].reverse()) {
    const tag = m[1];
    const eq = eqs[tag];
    if (!eq) continue;
    const tagAt = s.lastIndexOf(m[0]);
    if (tagAt < 0) continue;
    const before = squeeze(s.slice(0, tagAt));
    const want = squeeze(eq.text).c;
    // The longest run of characters ending right before the number (ignoring up to 3 stray symbols such as "%")
    // that also appears inside the equation's own text: that run is the flattened equation.
    let best = { k: 0, end: 0 };
    for (let skip = 0; skip <= 3 && skip < before.c.length; skip++) {
      const tail = before.c.slice(0, before.c.length - skip);
      let k = Math.min(want.length, tail.length);
      while (k > 0 && !want.includes(tail.slice(tail.length - k))) k--;
      if (k > best.k) best = { k, end: tail.length };
      if (skip === 0 && /[A-Za-z0-9)\]}]$/.test(before.c)) break;
    }
    const { k } = best;
    if (k < Math.min(want.length, 4) || (k < 12 && k < 0.6 * want.length)) continue;
    const start = before.at[best.end - k];
    s = `${s.slice(0, start)}${eqToken(tag, chapter, eq.w)} ${s.slice(tagAt + m[0].length).trimStart()}`;
  }
  // Unnumbered display equations ("u…" keys): their whole PDF text must appear in the line (spacing aside).
  for (const [key, eq] of Object.entries(eqs)) {
    if (!key.startsWith("u")) continue;
    const want = squeeze(eq.text).c;
    if (want.length < 10 || !want.includes("=")) continue;
    const line = squeeze(s);
    const at = line.c.indexOf(want);
    if (at < 0) continue;
    const start = line.at[at];
    const end = line.at[at + want.length - 1] + 1;
    s = `${s.slice(0, start)}${eqToken(key, chapter, eq.w)} ${s.slice(end).trimStart()}`;
  }
  return s;
}

/** Splits a line into text and equation pieces for rendering. */
type Piece = { t: string } | { eq: string; chapter: string; w: number };
export function splitEquations(text: string): Piece[] {
  return text
    .split(new RegExp(`${EQ_MARK}eq:([^${EQ_MARK}]+)${EQ_MARK}`))
    .map((p, i): Piece => {
      if (i % 2 === 0) return { t: p };
      const [chapter, eq, w] = p.split("|");
      return { eq, chapter, w: Number(w) || 0 };
    })
    .filter((p) => !("t" in p) || (p as { t: string }).t.length > 0);
}
