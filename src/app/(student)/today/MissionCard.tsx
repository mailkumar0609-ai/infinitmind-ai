import Link from "next/link";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { TodayView } from "@/lib/agent/today";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { startTest } from "@/app/(student)/tests/actions";

type Mission = NonNullable<TodayView["mission"]>;

const big = `${buttonCls} min-h-12 w-full text-base`;

/** Today's mission: the one bold card on the page, with a single full-width action. */
export function MissionCard({ lang, m, openAttemptId, strategy = true }: { lang: Lang; m: Mission; openAttemptId: string | null; strategy?: boolean }) {
  const names = m.focus.map((f) => f.name);
  const shown = names.slice(0, 2);
  const more = names.length - shown.length;
  return (
    <section
      id="mission-detail"
      className="scroll-mt-20 flex flex-col gap-4 overflow-hidden rounded-3xl border border-brand-200 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(37,56,214,0.35)] md:p-6 dark:border-brand-900 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-brand-600 px-3 py-1 text-xs font-semibold text-white">{t(lang, `mk_${m.kind}` as MsgKey)}</span>
        <span className="inline-flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {tf(lang, "missionQuestions", { q: m.questions, t: m.minutes })}
        </span>
      </div>

      {shown.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {shown.map((n) => (
            <li key={n} className="line-clamp-2 text-lg font-semibold leading-snug text-brand-950 dark:text-white">
              {n}
            </li>
          ))}
          {more > 0 && <li className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "missionMoreTopics", { n: more })}</li>}
        </ul>
      )}

      {strategy && m.kind === "mock" && m.status !== "done" && (
        <Link href="/mock/strategy" className="rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-950 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-100">
          {t(lang, "esMockDayLink")}
        </Link>
      )}

      {m.teach && m.status !== "done" && !openAttemptId && (
        <div className="flex flex-col gap-2 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">{m.teachSeen ? `✓ ${t(lang, "teachSeen")}` : t(lang, "teachTitle")}</p>
          <ul className="list-disc pl-5 text-sm text-emerald-950 dark:text-emerald-100">
            {m.teach.lines.length > 0 && <li>{tf(lang, "teachSumLines", { n: m.teach.lines.length })}</li>}
            {m.teach.example && <li>{t(lang, "teachSumExample")}</li>}
            {m.teach.trap && <li>{t(lang, "teachSumTrap")}</li>}
            {m.teach.retest.length > 0 && <li>{tf(lang, "teachSumRetest", { n: m.teach.retest.length })}</li>}
          </ul>
          <Link href="/today/learn" className={m.teachSeen ? `${secondaryButtonCls} self-start` : big}>
            {t(lang, m.teachSeen ? "teachAgain" : "teachOpen")}
          </Link>
        </div>
      )}

      {m.status === "done" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">{tf(lang, "missionDone", { s: m.score ?? 0, m: m.maxScore ?? 0 })}</p>
          {m.attemptId && (
            <Link href={`/attempts/${m.attemptId}/report`} className={secondaryButtonCls}>
              {t(lang, "viewSubmission")}
            </Link>
          )}
        </div>
      ) : openAttemptId ? (
        <Link href={`/attempts/${openAttemptId}`} className={big}>
          {t(lang, "missionResume")}
        </Link>
      ) : (
        m.testId && (
          <form action={startTest}>
            <input type="hidden" name="testId" value={m.testId} />
            <button type="submit" className={m.teach && !m.teachSeen ? `${secondaryButtonCls} min-h-12 w-full text-base` : big}>
              {t(lang, m.teach && !m.teachSeen ? "teachSkip" : "missionStart")}
            </button>
          </form>
        )
      )}

      {m.reasons.some((r) => r.key.startsWith("rsCn")) && (
        <div className="flex flex-col gap-1 rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="font-semibold">{t(lang, "councilTitle")}</p>
          {m.reasons
            .filter((r) => r.key.startsWith("rsCn"))
            .map((r, i) => (
              <p key={i}>{tf(lang, r.key as MsgKey, r.vars ?? {})}</p>
            ))}
        </div>
      )}

      {m.reasons.length > 0 && (
        <details className="group border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold text-brand-700 dark:text-brand-300">
            {t(lang, "whyThis")}
            <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {m.reasons.filter((r) => !r.key.startsWith("rsCn")).map((r, i) => (
              <li key={i}>{tf(lang, r.key as MsgKey, r.vars ?? {})}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const DAY = { en: ["S", "M", "T", "W", "T", "F", "S"], hi: ["र", "सो", "मं", "बु", "गु", "शु", "श"] };
const RING: Record<string, string> = {
  done: "bg-emerald-600 text-white",
  started: "bg-amber-500 text-white",
  expired: "bg-red-100 text-red-700 ring-1 ring-red-300 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-800",
  ready: "bg-white text-brand-700 ring-2 ring-brand-500 dark:bg-zinc-900 dark:text-brand-300",
  none: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

/** Last 7 days as day circles: done, missed, today. */
export function WeekDays({ lang, week }: { lang: Lang; week: { date: string; status: string }[] }) {
  const done = week.filter((d) => d.status === "done").length;
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{tf(lang, "weekStrip", { n: done })}</p>
      <ol className="grid grid-cols-7 gap-1.5">
        {week.map((d) => (
          <li key={d.date} className="flex flex-col items-center">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${RING[d.status] ?? RING.none}`}
              title={`${d.date}: ${d.status}`}
            >
              {d.status === "done" ? "✓" : DAY[lang === "hi" ? "hi" : "en"][new Date(`${d.date}T00:00:00Z`).getUTCDay()]}
            </span>
          </li>
        ))}
      </ol>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          {t(lang, "weekDone")}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-red-300" />
          {t(lang, "weekMissed")}
        </span>
      </p>
    </section>
  );
}
