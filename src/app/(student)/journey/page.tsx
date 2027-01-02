import { Suspense } from "react";
import Link from "next/link";
import { EXAM_SUBJECTS } from "@/config/neetPattern";
import { JOURNEY_LEVELS } from "@/config/journey";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, tf, type Lang } from "@/lib/i18n";
import { beaten } from "@/lib/journey";
import { getJourney, nextStep, type JourneyState, type NextStep } from "@/lib/journeyServer";
import { getPracticeState } from "@/lib/practiceServer";
import { Loading, Shell, linkCls } from "@/app/ui";
import { JourneyCard } from "./JourneyCard";
import { Stars } from "./Stars";

export const metadata = { title: "Journey" };

export default function JourneyPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Journey />
    </Suspense>
  );
}

async function Journey() {
  const { user, profile } = await requireStudent("/journey");
  const lang = profile.preferredLanguage;
  const { tracking } = await getConsentState(profile);
  if (!tracking)
    return (
      <Shell nav title={t(lang, "joTitle")} lang={lang}>
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      </Shell>
    );
  const [j, practice] = await Promise.all([getJourney(user.id, lang, profile.exam), getPracticeState(user.id, lang, new Date(), profile.exam)]);
  return (
    <Shell nav title={t(lang, "joTitle")} lang={lang}>
      <JourneyView lang={lang} j={j} next={nextStep(j, practice.weak.map((w) => w.chapterId))} subjects={EXAM_SUBJECTS[profile.exam]} />
    </Shell>
  );
}

export function JourneyView({ lang, j, next, subjects }: { lang: Lang; j: JourneyState; next: NextStep | null; subjects: readonly (typeof EXAM_SUBJECTS)["neet"][number][] }) {
  const done = j.chapters.filter((c) => beaten(j.stars.get(c.id))).length;
  return (
    <>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "joHelp")}</p>
      {next && <JourneyCard lang={lang} next={next} link={false} />}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">{tf(lang, "joDone", { n: done, m: j.chapters.length })}</p>
        <div className="h-2.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-amber-400" style={{ width: `${j.chapters.length ? (100 * done) / j.chapters.length : 0}%` }} />
        </div>
      </div>
      {subjects.map((s) => {
        const list = j.chapters.filter((c) => c.subject === s);
        if (!list.length) return null;
        return (
          <details key={s} open={next?.chapter.subject === s} className="group">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-lg font-semibold text-brand-950 dark:text-white">
              {t(lang, s)}
              <span className="text-sm font-normal text-zinc-600 dark:text-zinc-400">
                {list.filter((c) => beaten(j.stars.get(c.id))).length} / {list.length}
              </span>
            </summary>
            <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((c) => {
                const st = j.stars.get(c.id);
                const n = JOURNEY_LEVELS.reduce((a, l) => a + (st?.[l] ?? 0), 0);
                return (
                  <li key={c.id}>
                    <Link href={`/journey/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-600 dark:hover:text-brand-300">
                      <span className={`min-w-0 leading-snug ${beaten(st) ? "font-semibold" : ""}`}>{c.name}</span>
                      {n > 0 ? (
                        <span className="flex shrink-0 items-center gap-1 tabular-nums">
                          {n}
                          <Stars n={1} of={1} label={tf(lang, "joStars", { n, m: 12 })} />
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "joNew")}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </>
  );
}
