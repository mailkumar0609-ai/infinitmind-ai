import Link from "next/link";
import { JEE_ADVANCED_MOCK } from "@/config/neetPattern";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { PLACE_MIN } from "@/app/MockPlace";
import type { AdvancedWeeklyView } from "@/lib/jee/advancedWeeklyServer";
import type { AdvancedMockView } from "@/lib/jee/advancedMockServer";
import { startAdvancedMock, startTest } from "@/app/(student)/tests/actions";
import { buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";

const SUBJECT: Record<string, MsgKey> = { mathematics: "mathematics", physics: "physics", chemistry: "chemistry" };
const LIST: Record<string, MsgKey> = { crl: "jaListCrl", obc: "jaListObc", sc: "jaListSc" };

/** Full JEE Advanced mock: Paper 1 and Paper 2, and the two results added up against the official qualifying percentages. */
export function AdvancedMock({ lang, mocks, canStart, error }: { lang: Lang; mocks: AdvancedMockView[]; canStart: boolean; error?: MsgKey | null }) {
  const [now, ...old] = mocks;
  const done = !now || now.papers.every((p) => p.state === "submitted");
  return (
    <section id="advanced" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "jaMockTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "jaMockHelp", { y: JEE_ADVANCED_MOCK.untilYear })}</p>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{t(lang, error)}</p>}
      {now && <MockResult lang={lang} m={now} canStart={canStart} />}
      {canStart && done && (
        <form action={startAdvancedMock}>
          <button type="submit" className={now ? secondaryButtonCls : buttonCls}>
            {t(lang, now ? "jaMockNext" : "jaMockStart")}
          </button>
        </form>
      )}
      {old.map((m) => (
        <details key={m.n} className="text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-medium">
            {tf(lang, "jaMockN", { n: m.n })}
            {m.total ? ` · ${m.total.score}/${m.total.maxScore}` : ""}
          </summary>
          <MockResult lang={lang} m={m} canStart={false} />
        </details>
      ))}
    </section>
  );
}

/** This week's papers, the same for every student. The place is shown from PLACE_MIN students on. */
export function AdvancedWeekly({ lang, w, canStart }: { lang: Lang; w: AdvancedWeeklyView; canStart: boolean }) {
  const closes = new Date(Date.parse(w.closesAt) - 1000).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <section id="advanced-weekly" className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "jaWeekTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "jaWeekHelp", { d: closes })}</p>
      {w.rank && <p className="font-semibold tabular-nums">{w.rank.participants >= PLACE_MIN ? tf(lang, "mockRank", { r: w.rank.rank, n: w.rank.participants }) : tf(lang, "jaWeekFew", { n: w.rank.participants, min: PLACE_MIN })}</p>}
      <MockResult lang={lang} m={{ n: 0, papers: w.papers, total: w.total }} canStart={canStart} />
    </section>
  );
}

function MockResult({ lang, m, canStart }: { lang: Lang; m: AdvancedMockView; canStart: boolean }) {
  const { year, lists } = JEE_ADVANCED_MOCK.qualify;
  return (
    <div className="flex flex-col gap-3">
      {m.n > 0 && <p className="font-semibold">{tf(lang, "jaMockN", { n: m.n })}</p>}
      <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
        {m.papers.map((p) => (
          <li key={p.testId} className="flex min-h-12 items-center justify-between gap-3 py-2">
            <span>
              {tf(lang, "jaPaper", { n: p.paper })}
              {p.score !== null && <span className="tabular-nums"> · {p.score}/{p.maxScore}</span>}
            </span>
            {p.state === "submitted" && p.attemptId ? (
              <Link href={`/attempts/${p.attemptId}/report`} className={linkCls}>
                {t(lang, "mockSeeReport")}
              </Link>
            ) : p.state === "in_progress" && p.attemptId ? (
              <Link href={`/attempts/${p.attemptId}`} className={buttonCls}>
                {t(lang, "mockResume")}
              </Link>
            ) : (
              canStart && (
                <form action={startTest}>
                  <input type="hidden" name="testId" value={p.testId} />
                  <button type="submit" className={buttonCls}>
                    {t(lang, "startTest")}
                  </button>
                </form>
              )
            )}
          </li>
        ))}
      </ul>
      {m.total ? (
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-lg font-semibold tabular-nums">
            {tf(lang, "jaTotal", { s: m.total.score, m: m.total.maxScore, p: m.total.percent })}
          </p>
          <table className="w-full text-left tabular-nums">
            <tbody>
              {m.total.subjects.map((s) => (
                <tr key={s.subject} className="border-b border-zinc-200 dark:border-zinc-800">
                  <th scope="row" className="py-2 font-normal">{t(lang, SUBJECT[s.subject])}</th>
                  <td className="py-2 text-right">{s.score}/{s.maxScore}</td>
                  <td className="py-2 text-right">{s.percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <p className="font-medium">{tf(lang, "jaQualify", { y: year })}</p>
            <ul className="mt-1 flex flex-col gap-1">
              {lists.map((l) => {
                const ok = m.total!.lists.find((x) => x.id === l.id)!.ok;
                return (
                  <li key={l.id}>
                    <span className={ok ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-600 dark:text-zinc-400"}>{t(lang, ok ? "jaReached" : "jaNotYet")}</span> · {t(lang, LIST[l.id])}: {tf(lang, "jaRule", { t: l.total, s: l.subject })}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jaQualifyNote")}</p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jaBoth")}</p>
      )}
    </div>
  );
}
