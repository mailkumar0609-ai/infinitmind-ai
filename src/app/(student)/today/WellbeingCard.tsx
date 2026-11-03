import { t, type Lang, type MsgKey } from "@/lib/i18n";
import type { WellbeingNudge } from "@/lib/agents/wellbeing";

const KEYS: Record<Exclude<WellbeingNudge, "none">, { title: MsgKey; body: MsgKey }> = {
  restDay: { title: "wbRestTitle", body: "wbRestBody" },
  comeBack: { title: "wbBackTitle", body: "wbBackBody" },
  scoreDip: { title: "wbDipTitle", body: "wbDipBody" },
};

/** A gentle nudge from the burnout rules. Shown only when the rules fire. */
export function WellbeingCard({ lang, nudge }: { lang: Lang; nudge: Exclude<WellbeingNudge, "none"> }) {
  const k = KEYS[nudge];
  return (
    <section role="status" className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
      <h2 className="font-semibold text-emerald-900 dark:text-emerald-200">{t(lang, k.title)}</h2>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, k.body)}</p>
      <p className="text-xs text-zinc-500">{t(lang, "wbHelp")}</p>
    </section>
  );
}
