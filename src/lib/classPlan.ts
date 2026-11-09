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
