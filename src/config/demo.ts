/**
 * Sample content for /demo (what a founder shows an investor or reviewer). Everything here is ORIGINAL text written for
 * the demo: no NCERT, NTA or coaching text (CLAUDE.md rule 6). The page makes no model calls and writes nothing.
 * The sample question's answer is recomputed by code in demo.test.ts, so the demo can never show a wrong key.
 */
import type { OptionLabel } from "@/lib/types";

export const DEMO_QUESTION = {
  subject: "Physics",
  topic: "Rotational motion",
  stem: "A solid sphere rolls without slipping up a 30° incline with an initial speed of 7 m/s at the bottom. How far along the incline does it travel before it momentarily stops? (g = 9.8 m/s²)",
  options: { A: "3.5 m", B: "5 m", C: "7 m", D: "10 m" } as Record<OptionLabel, string>,
  answer: "C" as OptionLabel,
  /** The same working the photo solver writes, as an expression the safe calculator can run. */
  workExpr: "(7/10)*7^2/(9.8*0.5)",
  explanation:
    "Rolling without slipping: kinetic energy = ½mv² + ½Iω² = (7/10)mv² for a solid sphere. At the stop it all becomes mg·d·sin 30°. The mass cancels, so d = (7/10)·v² / (g·sin 30°) = 0.7 × 49 / 4.9 = 7 m.",
};

export const DEMO_PHOTO = {
  question: "Same question as above, photographed from a printed page.",
  /** A case the app accepts: the working matches exactly one option. */
  verified: { working: "d = (7/10) × 7² / (9.8 × 0.5) = 7.0 m", matched: "C" as OptionLabel },
  /** A case the app refuses: the working matches no option, so nothing wrong is shown. */
  refused: { working: "d = 6.2 m (the model's working had a slip)", message: "I could not verify this answer, so I am not showing it. Let me guide you step by step instead." },
};

export const DEMO_LESSON = {
  title: "Rolling without slipping: where the energy goes",
  subject: "Physics",
  ncertRef: "Read in NCERT Class 11 Physics, chapter “System of Particles and Rotational Motion” (rolling motion).",
  idea: [
    "A rolling body has two kinds of kinetic energy: motion of its centre, and spinning about it.",
    "For rolling without slipping, v = ωR links them, so one speed describes both.",
    "A solid sphere keeps 5/7 of its energy as translation and 2/7 as spin; a ring keeps half and half.",
  ],
  trap: "Treating the sphere like a sliding block. A block with the same speed would stop after v² / (2 g sin 30°) = 5 m (option B), but the rolling sphere also has spin energy to use up, so it travels farther: 7 m.",
  check: {
    q: "A ring and a solid sphere of the same mass and radius roll up the same incline from the same speed. Which goes farther up?",
    a: "The ring. Its total kinetic energy is mv² (half translation, half spin), against 0.7 mv² for the sphere, so it has more energy to turn into height.",
  },
};

/** 2026 hold-out: the share of the paper inside the top 25% of NCERT read in our ranking order (docs/PREDICTION_RESULTS.md). */
export const DEMO_FORECAST = [
  { subject: "Biology", ours: 44, random: 25 },
  { subject: "Physics", ours: 57, random: 25 },
  { subject: "Chemistry", ours: 51, random: 22 },
];
