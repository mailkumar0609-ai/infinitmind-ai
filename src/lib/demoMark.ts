import { NEET_MARKING } from "@/config/neetPattern";
import { acceptsAnswer } from "@/lib/agents/marker";
import type { OptionLabel } from "@/lib/types";

/** The score one NEET question earns, by the same rules as the real marker: +4 right, −1 wrong, 0 for a skip. */
export function demoScore(key: OptionLabel, chosen: OptionLabel | null): number {
  if (chosen === null) return NEET_MARKING.unattempted;
  return acceptsAnswer(key, chosen) ? NEET_MARKING.correct : NEET_MARKING.wrong;
}
