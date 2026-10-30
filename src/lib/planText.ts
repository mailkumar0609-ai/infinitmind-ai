import { daysLeft, type PlanState } from "@/lib/plans";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";

/** "Plus", "Pro" or "Free" in the student's language. */
export const planName = (lang: Lang, id: string) => t(lang, `planName_${id}` as MsgKey);

/** One line under the plan name: trial days left, paid end date, or nothing for Free. */
export function planStatusText(lang: Lang, state: PlanState, now = new Date()): string {
  if (state.source === "trial" && state.until) return tf(lang, "planTrial", { n: daysLeft(state.until, now) });
  if (state.source === "paid" && state.until) {
    const d = state.until.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    return tf(lang, "planPaidUntil", { d });
  }
  return t(lang, "planFreeStatus");
}
