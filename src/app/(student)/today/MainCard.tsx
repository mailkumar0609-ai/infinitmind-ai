import Link from "next/link";
import { BOSS_LEVEL, ROUND_SIZE } from "@/config/journey";
import { PlayButton } from "@/app/(student)/journey/PlayButton";
import { playLevel } from "@/app/(student)/journey/actions";
import { startMistakeRevision, startTest } from "@/app/(student)/tests/actions";
import { buttonCls } from "@/app/ui";
import type { TodayView } from "@/lib/agent/today";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { NextStep } from "@/lib/journeyServer";
import { MAX_REVISION } from "@/lib/practiceInsights";
import type { MainAction } from "@/lib/todayMain";

const big = `${buttonCls} min-h-14 w-full text-lg`;

/** The one thing to do now: what it is, how long it takes, one button. */
export function MainCard({ lang, action, view, journey, due }: { lang: Lang; action: MainAction; view: TodayView; journey: NextStep | null; due: number }) {
  const m = view.mission;
  const busy = t(lang, "joBusy");
  let title = "";
  let detail = "";
  let button: React.ReactNode = null;
  if ((action === "resume" || action === "mission") && m) {
    title = m.focus.slice(0, 2).map((f) => f.name).join(", ") || t(lang, `mk_${m.kind}` as MsgKey);
    detail = tf(lang, "missionQuestions", { q: m.questions, t: m.minutes });
    button =
      action === "resume" && view.openAttemptId ? (
        <Link href={`/attempts/${view.openAttemptId}`} className={big}>
          {t(lang, "missionResume")}
        </Link>
      ) : m.teach && !m.teachSeen ? (
        <Link href="/today/learn" className={big}>
          {t(lang, "teachOpen")}
        </Link>
      ) : (
        <form action={startTest}>
          <input type="hidden" name="testId" value={m.testId ?? ""} />
          <PlayButton className={big} busy={busy}>
            {t(lang, "missionStart")}
          </PlayButton>
        </form>
      );
  } else if (action === "mistakes") {
    title = tf(lang, "tmMistakes", { n: due });
    detail = t(lang, "tmMistakesHelp");
    button = (
      <form action={startMistakeRevision}>
        <PlayButton className={big} busy={busy}>
          {tf(lang, "pfRevButton", { n: Math.min(due, MAX_REVISION) })}
        </PlayButton>
      </form>
    );
  } else if (action === "journey" && journey) {
    title = journey.chapter.name;
    detail = `${journey.level === BOSS_LEVEL ? t(lang, "joBoss") : tf(lang, "joLevel", { n: journey.level })}: ${tf(lang, "joSize", { n: ROUND_SIZE[journey.level] })}`;
    button = (
      <form action={playLevel}>
        <input type="hidden" name="chapter" value={journey.chapter.id} />
        <input type="hidden" name="level" value={journey.level} />
        <PlayButton className={big} busy={busy}>
          {t(lang, "joPlay")}
        </PlayButton>
      </form>
    );
  } else {
    title = t(lang, "tmPractice");
    button = (
      <Link href="/tests/new" className={big}>
        {t(lang, "buildYourOwn")}
      </Link>
    );
  }
  return (
    <section id="mission" aria-label={t(lang, "todayDoNow")} className="scroll-mt-20 flex flex-col gap-4 rounded-3xl border border-brand-200 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(37,56,214,0.35)] md:p-6 dark:border-brand-900 dark:bg-zinc-900">
      {m?.status === "done" && action !== "mission" && action !== "resume" && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{t(lang, "tmMissionDone")}</p>}
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold leading-snug text-brand-950 dark:text-white">{title}</h2>
        {detail && <p className="text-sm text-zinc-600 dark:text-zinc-400">{detail}</p>}
      </div>
      {button}
    </section>
  );
}

const TILES: { href: string; label: MsgKey; help: MsgKey }[] = [
  { href: "/journey", label: "joTitle", help: "tmJourney" },
  { href: "/rescue", label: "reTitle", help: "tmRescue" },
  { href: "/lab", label: "lbTitle", help: "tmLab" },
  { href: "/ask", label: "jeeHomeAsk", help: "tmAsk" },
];

/** Four doors, one tap each. */
export function Doors({ lang }: { lang: Lang }) {
  return (
    <nav aria-label={t(lang, "toolsTitle")}>
      <ul className="grid grid-cols-2 gap-3">
        {TILES.map((x) => (
          <li key={x.href} className="flex">
            <Link href={x.href} className="flex w-full flex-col gap-0.5 rounded-2xl border border-zinc-200 bg-white p-4 hover:border-brand-400 focus-visible:outline-2 focus-visible:outline-brand-600 dark:border-zinc-800 dark:bg-zinc-900">
              <span className="font-semibold leading-snug text-brand-950 dark:text-white">{t(lang, x.label)}</span>
              <span className="text-xs leading-snug text-zinc-600 dark:text-zinc-400">{t(lang, x.help)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
