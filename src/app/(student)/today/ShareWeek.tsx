import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls } from "@/app/ui";

/**
 * Share this week with a parent or friend. Nothing is sent by the app: the link opens WhatsApp with the text filled in,
 * and the student chooses who to send it to. Only counts and the score range are in the text (no answers, no names).
 */
export function ShareWeek(props: { lang: Lang; daysDone: number; streak: number; low: number | null; high: number | null; appUrl: string }) {
  const { lang, daysDone, streak, low, high, appUrl } = props;
  const score = low !== null && high !== null ? tf(lang, "shareScore", { low, high }) : t(lang, "shareNoScore");
  const text = tf(lang, "shareText", { done: daysDone, streak, score, url: appUrl });
  const href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "shareTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "shareHelp")}</p>
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${buttonCls} self-start`}>
        {t(lang, "shareButton")}
      </a>
    </section>
  );
}
