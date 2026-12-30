import Link from "next/link";
import { EXAM_SUBJECTS, JEE_MAIN_PATTERN } from "@/config/neetPattern";
import { t, tf, type Lang } from "@/lib/i18n";
import { getJeeStudy } from "@/lib/jee/server";
import { ChapterLinks } from "@/app/jee/ChapterLinks";
import { Shell, buttonCls, secondaryButtonCls, linkCls } from "@/app/ui";

/**
 * Today screen for a JEE Main student. The NEET day plan (missions, forecasts, NCERT lines) is NEET-only, so a JEE
 * student sees what JEE Main practice there is; tests open as soon as approved JEE questions exist.
 */
export async function JeeHome({ lang, studentId, available }: { lang: Lang; studentId: string; available: number }) {
  const today = available > 0 ? (await getJeeStudy(studentId, lang)).plan[0] : null;
  const total = JEE_MAIN_PATTERN.sections.reduce((n, s) => n + s.questions, 0);
  return (
    <Shell nav title={t(lang, "jeeHomeTitle")} lang={lang}>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "jeeHomeIntro")}</p>
      <ul className="grid grid-cols-3 gap-3" aria-label={t(lang, "examLabel")}>
        {EXAM_SUBJECTS["jee-main"].map((s) => (
          <li key={s} className="rounded-xl border border-zinc-200 p-3 text-center dark:border-zinc-800">
            <span className="block text-sm font-semibold">{t(lang, s)}</span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{total / 3} · 20 + 5</span>
          </li>
        ))}
      </ul>
      {available > 0 && <p className="text-sm font-medium">{tf(lang, "jeeHomeReady", { n: available })}</p>}
      {available > 0 && <p className="text-sm">{t(lang, "jeeHomeAdvanced")}</p>}
      {today && today.kind === "chapters" && (
        <section className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
          <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "jeeTodayTitle")}</h2>
          <ChapterLinks lang={lang} chapters={today.chapters} />
          <Link href="/plan" className={`${linkCls} self-start text-sm`}>
            {t(lang, "jeeSeePlan")}
          </Link>
        </section>
      )}
      {available === 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">{t(lang, "jeeHomeSoon")}</p>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/tests" className={buttonCls}>
          {t(lang, "jeeHomeTests")}
        </Link>
        <Link href="/ask" className={secondaryButtonCls}>
          {t(lang, "jeeHomeAsk")}
        </Link>
      </div>
      <Link href="/profile" className={linkCls}>
        {t(lang, "jeeHomeSwitch")}
      </Link>
    </Shell>
  );
}
