import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BOSS_LEVEL, JOURNEY_LEVELS, ROUND_SIZE, type JourneyLevel } from "@/config/journey";
import { labForChapter } from "@/lib/labs/defs";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { beaten, isOpen, nextLevel, type Stars as StarMap } from "@/lib/journey";
import { getJourney, learnHref } from "@/lib/journeyServer";
import { ErrorText, Loading, Shell, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { PlayButton } from "../PlayButton";
import { Stars } from "../Stars";
import { playLevel } from "../actions";

export const metadata = { title: "Journey" };

export default function ChapterPage(props: { params: Promise<{ chapterId: string }>; searchParams: Promise<{ e?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Chapter {...props} />
    </Suspense>
  );
}

const ERRORS = ["errNotEnough", "errBuildLimit", "errBuildFailed"] as const;

async function Chapter({ params, searchParams }: { params: Promise<{ chapterId: string }>; searchParams: Promise<{ e?: string }> }) {
  const [{ chapterId }, { e }] = await Promise.all([params, searchParams]);
  const { user, profile } = await requireStudent(`/journey/${chapterId}`);
  const lang = profile.preferredLanguage;
  const [{ tracking }, j] = await Promise.all([getConsentState(profile), getJourney(user.id, lang, profile.exam)]);
  const ch = j.chapters.find((c) => c.id === chapterId);
  if (!ch) notFound();
  const learn = learnHref(profile.exam, chapterId);
  const lab = labForChapter(chapterId);
  return (
    <Shell nav title={ch.name} lang={lang}>
      <ErrorText lang={lang} error={ERRORS.find((x) => x === e)} />
      <Path lang={lang} chapterId={chapterId} stars={j.stars.get(chapterId)} learn={learn} canPlay={tracking} />
      {lab && (
        <Link href={`/lab/${lab.id}`} className={linkCls}>
          {tf(lang, "lbFromChapter", { t: lab.title[lang] })}
        </Link>
      )}
      <Link href="/journey" className={linkCls}>
        {t(lang, "joAll")}
      </Link>
    </Shell>
  );
}

const ABOUT: Record<JourneyLevel, MsgKey> = { 1: "joAbout1", 2: "joAbout2", 3: "joAbout3", 4: "joAbout4" };

/** The chapter as a path: learn, three short levels, the boss round. */
export function Path({ lang, chapterId, stars, learn, canPlay }: { lang: Lang; chapterId: string; stars: StarMap | undefined; learn: string | null; canPlay: boolean }) {
  const next = nextLevel(stars);
  const dot = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold";
  return (
    <ol className="flex flex-col">
      {learn && (
        <li className="relative flex gap-4 pb-7 before:absolute before:bottom-0 before:left-[21px] before:top-11 before:w-0.5 before:bg-zinc-300 dark:before:bg-zinc-700">
          <span aria-hidden className={`${dot} bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2m0-14c1.5-1.5 4-2 8-2v14c-4 0-6.5.5-8 2m0-14v14" />
            </svg>
          </span>
          <div className="flex flex-col gap-1 pt-1.5">
            <h2 className="font-semibold">{t(lang, "joLearn")}</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "joLearnHelp")}</p>
            <Link href={learn} className={`${linkCls} inline-flex min-h-11 items-center`}>
              {t(lang, "joLearnOpen")}
            </Link>
          </div>
        </li>
      )}
      {JOURNEY_LEVELS.map((l) => {
        const open = isOpen(stars, l);
        const n = stars?.[l] ?? 0;
        const boss = l === BOSS_LEVEL;
        const now = l === next;
        return (
          <li key={l} aria-current={now ? "step" : undefined} className={`relative flex gap-4 pb-7 ${boss ? "" : "before:absolute before:bottom-0 before:left-[21px] before:top-11 before:w-0.5 before:bg-zinc-300 dark:before:bg-zinc-700"}`}>
            <span aria-hidden className={`${dot} ${n > 0 ? "bg-amber-400 text-amber-950" : now ? "bg-brand-600 text-white ring-4 ring-brand-600/20" : boss ? "bg-[#0E1440] text-white dark:ring-1 dark:ring-zinc-600" : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"}`}>
              {boss ? "★" : l}
            </span>
            <div className="flex min-w-0 flex-col gap-1.5 pt-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="font-semibold">{boss ? t(lang, "joBoss") : tf(lang, "joLevel", { n: l })}</h2>
                {stars?.[l] !== undefined && <Stars n={n} label={tf(lang, "joStars", { n, m: 3 })} />}
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {tf(lang, "joSize", { n: ROUND_SIZE[l] })}{lang === "hi" ? "।" : "."} {t(lang, ABOUT[l])}
                {boss && !beaten(stars) && ` ${t(lang, "joSkip")}`}
              </p>
              {!open ? (
                <p className="text-sm font-medium">{tf(lang, "joLocked", { n: l - 1 })}</p>
              ) : (
                canPlay && (
                  <form action={playLevel} className="pt-1">
                    <input type="hidden" name="chapter" value={chapterId} />
                    <input type="hidden" name="level" value={l} />
                    <PlayButton className={now ? buttonCls : secondaryButtonCls} busy={t(lang, "joBusy")}>
                      {t(lang, stars?.[l] !== undefined ? "joAgain" : "joPlay")}
                    </PlayButton>
                  </form>
                )
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
