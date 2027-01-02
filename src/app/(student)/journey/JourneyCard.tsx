import Link from "next/link";
import { BOSS_LEVEL, ROUND_SIZE } from "@/config/journey";
import type { NextStep } from "@/lib/journeyServer";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, linkCls } from "@/app/ui";
import { PlayButton } from "./PlayButton";
import { playLevel } from "./actions";

/** One tap into the next short round (Today and /journey). */
export function JourneyCard({ lang, next, link = true }: { lang: Lang; next: NextStep; link?: boolean }) {
  const boss = next.level === BOSS_LEVEL;
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/30">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold leading-snug text-brand-950 dark:text-white">{next.chapter.name}</h2>
        <p className="text-sm">
          {boss ? t(lang, "joBoss") : tf(lang, "joLevel", { n: next.level })}: {tf(lang, "joSize", { n: ROUND_SIZE[next.level] })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <form action={playLevel}>
          <input type="hidden" name="chapter" value={next.chapter.id} />
          <input type="hidden" name="level" value={next.level} />
          <PlayButton className={buttonCls} busy={t(lang, "joBusy")}>
            {t(lang, "joPlay")}
          </PlayButton>
        </form>
        {link && (
          <Link href="/journey" className={`${linkCls} inline-flex min-h-11 items-center`}>
            {t(lang, "joAll")}
          </Link>
        )}
      </div>
    </section>
  );
}
