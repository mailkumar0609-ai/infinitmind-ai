import type { OptionLabel } from "@/lib/types";

/** The option a student said aloud ("option b", "B", "bee", "दूसरा", "बी", "2"), or null when it is unclear. */
export function spokenOption(said: string): OptionLabel | null {
  const s = said.toLowerCase().replace(/[().,!?।]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  const table: [OptionLabel, string[]][] = [
    ["A", ["a", "ay", "eh", "option a", "option 1", "1", "one", "first", "ए", "ऐ", "पहला", "पहली", "विकल्प ए", "एक"]],
    ["B", ["b", "be", "bee", "option b", "option 2", "2", "two", "second", "बी", "बि", "दूसरा", "दूसरी", "विकल्प बी", "दो"]],
    ["C", ["c", "see", "sea", "cee", "option c", "option 3", "3", "three", "third", "सी", "सि", "तीसरा", "तीसरी", "विकल्प सी", "तीन"]],
    ["D", ["d", "dee", "option d", "option 4", "4", "four", "fourth", "forth", "डी", "डि", "चौथा", "चौथी", "विकल्प डी", "चार"]],
  ];
  // whole utterance first, then the last word ("I think it is option c" → "c")
  const words = s.split(" ");
  const tails = [s, words.slice(-2).join(" "), words[words.length - 1]];
  for (const t of tails) for (const [l, forms] of table) if (forms.includes(t)) return l;
  return null;
}
