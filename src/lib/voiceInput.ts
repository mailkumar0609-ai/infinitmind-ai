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

/**
 * What a student said after raising a hand, so the class can react like a live teacher. Only a real subject doubt
 * ("doubt") goes to the NCERT tutor (an AI call); everything else is handled by the class itself, free:
 *   repeat  "repeat", "say that again", "once more", "दोबारा", "phir se"
 *   wait    "wait", "pause", "one minute", "रुको", "ruko"
 *   unclear "I didn't understand", "not clear", "explain again", "समझ नहीं आया", "samajh nahi aaya"
 *   slower / faster   "slowly", "too fast", "धीरे" / "faster", "जल्दी"
 *   next    "next", "continue", "go on", "got it", "आगे", "aage"
 *   yes / no          answers to "Is your doubt clear now?"
 *   nothing           "nothing", "never mind", "कुछ नहीं"
 */
export type Utterance = "repeat" | "wait" | "unclear" | "slower" | "faster" | "next" | "yes" | "no" | "nothing" | "doubt" | "empty";

const has = (s: string, list: string[]) => list.some((w) => (/^[a-z ]+$/.test(w) ? new RegExp(`(^|\\s)${w}(\\s|$)`).test(s) : s.includes(w)));

export function classifyUtterance(said: string): Utterance {
  const s = said.toLowerCase().replace(/[.,!?।'’"]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return "empty";
  const words = s.split(" ").length;
  // a question about the subject wins over a stray command word ("why does DNA repeat …")
  const subject = words >= 5 && has(s, ["why", "how", "what", "which", "when", "where", "difference", "meaning", "mean", "explain why", "क्यों", "कैसे", "क्या होता", "क्या है", "अंतर", "kyu", "kyon", "kaise", "matlab", "kya hota", "kya hai"]);
  if (subject && !has(s, ["repeat that", "repeat it", "repeat again", "please repeat", "say again", "dobara", "phir se", "दोबारा", "फिर से", "samajh nahi", "समझ नहीं", "not clear", "didn t understand", "did not understand"])) return "doubt";
  if (has(s, ["repeat", "say that again", "say it again", "once more", "one more time", "again please", "come again", "pardon", "dobara", "phir se bolo", "phir se boliye", "fir se", "दोबारा", "फिर से बोलो", "फिर से बोलिए", "फिर से"])) return "repeat";
  if (has(s, ["didn t understand", "did not understand", "don t understand", "do not understand", "not clear", "unclear", "confused", "explain again", "explain it again", "explain differently", "another way", "samajh nahi", "samjha nahi", "nahi samjha", "समझ नहीं", "समझा नहीं", "नहीं समझा", "समझ में नहीं"])) return "unclear";
  if (has(s, ["slow", "slower", "slowly", "too fast", "dheere", "dhire", "धीरे"])) return "slower";
  if (has(s, ["faster", "speed up", "quick", "quickly", "jaldi", "tez", "जल्दी", "तेज़", "तेज"])) return "faster";
  if (has(s, ["wait", "pause", "hold on", "one minute", "one second", "just a minute", "stop", "ruko", "rukiye", "ek minute", "रुको", "रुकिए", "एक मिनट"])) return "wait";
  if (words <= 4 && has(s, ["nothing", "never mind", "no doubt", "no question", "kuch nahi", "कुछ नहीं", "कोई सवाल नहीं"])) return "nothing";
  if (words <= 4 && has(s, ["next", "continue", "go on", "go ahead", "carry on", "got it", "move on", "aage", "आगे", "आगे बढ़ो", "चलो"])) return "next";
  if (words <= 4 && has(s, ["yes", "yeah", "yup", "yep", "ok", "okay", "clear", "it is clear", "understood", "haan", "ha", "ji", "हाँ", "हां", "जी", "समझ गया", "समझ गई", "samajh gaya", "samajh gayi"])) return "yes";
  if (words <= 4 && has(s, ["no", "nope", "not yet", "nahi", "na", "नहीं", "ना"])) return "no";
  // anything else with a few words is a doubt about the lesson
  return words >= 2 ? "doubt" : "empty";
}
