import { numericKeyText, parseNumericKey } from "@/lib/numericAnswer";
import { formatMultiKey } from "@/lib/report";
import type { QuestionResult } from "@/lib/types";

type Answered = Pick<QuestionResult, "chosen" | "chosenMulti" | "numeric" | "answer" | "multiKey" | "numericKey">;

/** What the student answered, for a question of any kind (option, several options, number); null when left blank. */
export const givenText = (r: Answered): string | null => r.chosen ?? (r.chosenMulti?.length ? r.chosenMulti.join(", ") : r.numeric || null);

/** The official key in the same form. `or` joins alternatives. */
export function keyText(r: Answered, or: string): string {
  if (r.multiKey) return formatMultiKey(r.multiKey, or);
  const num = parseNumericKey(r.numericKey);
  if (num) return numericKeyText(num);
  return Array.isArray(r.answer) ? r.answer.join(` ${or} `) : String(r.answer ?? "");
}
