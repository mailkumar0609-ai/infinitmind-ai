/**
 * Quick questions during class: each check question is asked right after the teaching point it is about (pure, tested).
 * The point is the one sharing the most content words with the question and its key; with no shared words (Hindi text has
 * none of the English word forms) the questions are spread evenly over the points.
 */
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{5,}/g) ?? []);

export function pointOf(q: { stem: string; options: Record<string, string>; answer: string }, points: { text: string }[], k = 0, nQ = 1): number {
  const qw = words(`${q.stem} ${q.options[q.answer] ?? ""}`);
  let best = 0;
  let score = -1;
  points.forEach((p, i) => {
    const sc = [...words(p.text)].filter((w) => qw.has(w)).length;
    if (sc > score) [best, score] = [i, sc];
  });
  return score > 0 ? best : Math.min(points.length - 1, Math.floor((k * points.length) / Math.max(1, nQ)));
}

const natural = (no: string) => no.split(".").map((n) => Number(n) || 0);
const cmp = (a: string, b: string) => {
  const x = natural(a);
  const y = natural(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
  return 0;
};

/** The next section of the chapter (printed order, 5.2 before 5.10) that has a class ready, or null. */
export function nextClass(sections: { id: string; section_no: string; title_en: string }[], ready: Set<string>, currentId: string): { id: string; title: string } | null {
  const ordered = [...sections].sort((a, b) => cmp(a.section_no, b.section_no));
  const at = ordered.findIndex((x) => x.id === currentId);
  const next = ordered.slice(at + 1).find((x) => ready.has(x.id));
  return next ? { id: next.id, title: `${next.section_no} ${next.title_en}` } : null;
}

const FIG_RE = /\bFig(?:ure|s?\.?)?\s*(\d{1,2}\.\d{1,2})/gi;

/** Figure numbers an NCERT text refers to ("Figure 2.1", "Fig. 2.1", "(Fig 2.1)"), in the order they appear. */
export function figureRefs(text: string): string[] {
  return [...new Set([...text.matchAll(FIG_RE)].map((m) => m[1]))];
}

/**
 * One NCERT figure for each teaching point: the first figure its cited sources refer to that exists in the chapter's
 * figure list; a figure is shown once, on the first point that cites it.
 */
export function figuresForPoints(
  points: { cite: number[] }[],
  sources: { n: number; text: string }[],
  available: Set<string>,
): (string | null)[] {
  const used = new Set<string>();
  return points.map((p) => {
    for (const n of p.cite) {
      const src = sources.find((s) => s.n === n);
      for (const f of src ? figureRefs(src.text) : []) {
        if (available.has(f) && !used.has(f)) {
          used.add(f);
          return f;
        }
      }
    }
    return null;
  });
}
