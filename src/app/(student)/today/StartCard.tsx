import Link from "next/link";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { TARGET_MAX, TARGET_MIN } from "@/lib/goal";
import { buttonCls, inputCls } from "@/app/ui";
import { setTargetScore, skipTargetScore } from "@/app/(student)/plan/actions";
import { startPredictionTest } from "@/app/(student)/tests/actions";

export interface StartState {
  target: number | null;
  examYear: number;
  predicted: boolean;
  needed: number;
  missionDone: boolean;
  mockDone: boolean;
  /** The student chose "Skip for now" on the target step. */
  targetSkipped?: boolean;
}

/** Steps done, for hiding the card once the whole loop is running. */
export const startDone = (s: StartState) => [s.target !== null || !!s.targetSkipped, s.predicted, s.missionDone, s.mockDone];

/**
 * First thing a new student sees: the target, what the AI will do for them, and four steps to switch the whole system
 * on. Only the first unfinished step has a button, so there is always exactly one clear next action.
 */
export function StartCard({ lang, s }: { lang: Lang; s: StartState }) {
  const done = startDone(s);
  const n = done.filter(Boolean).length;
  const current = done.indexOf(false);
  const steps: { key: MsgKey; help: MsgKey; vars?: Record<string, string | number> }[] = [
    { key: "stTarget", help: "stTargetHelp" },
    { key: "stPredict", help: "stPredictHelp", vars: { n: s.needed } },
    { key: "stMission", help: "stMissionHelp" },
    { key: "stMock", help: "stMockHelp" },
  ];
  return (
    <section className="flex flex-col gap-4 rounded-2xl border-2 border-brand-300 bg-white p-5 shadow-[0_2px_8px_rgba(14,20,64,0.10)] dark:border-brand-700 dark:bg-zinc-900">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-brand-950 dark:text-white">
          {s.target ? tf(lang, "stTitleTarget", { t: s.target, y: s.examYear }) : tf(lang, "stTitle", { y: s.examYear })}
        </h2>
        <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{t(lang, "stWhat")}</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden>
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${(100 * n) / 4}%` }} />
        </div>
        <span className="text-sm font-semibold tabular-nums">{tf(lang, "stProgress", { n })}</span>
      </div>
      <ol className="flex flex-col gap-3">
        {steps.map((st, i) => (
          <li key={st.key} className={`flex gap-3 rounded-xl p-3 ${i === current ? "bg-brand-50 dark:bg-brand-950/40" : ""}`}>
            <span
              aria-hidden
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${done[i] ? "bg-emerald-600 text-white" : i === current ? "bg-brand-600 text-white" : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"}`}
            >
              {done[i] ? (i === 0 && s.target === null ? "–" : "✓") : i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className={`font-medium ${done[i] ? "text-zinc-500 line-through dark:text-zinc-400" : ""}`}>
                {i === 0 && done[0] && s.target === null ? t(lang, "stTargetSkipped") : tf(lang, st.key, st.vars ?? {})}
                <span className="sr-only">{done[i] ? ` (${t(lang, "stDone")})` : ""}</span>
              </p>
              {i === current && (
                <>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, st.help, st.vars ?? {})}</p>
                  {i === 0 && (
                    <form action={setTargetScore} className="flex flex-wrap items-end gap-2">
                      <input
                        name="target"
                        type="number"
                        inputMode="numeric"
                        min={TARGET_MIN}
                        max={TARGET_MAX}
                        step={1}
                        required
                        placeholder="600"
                        aria-label={t(lang, "goalLabel")}
                        className={`${inputCls} w-32`}
                      />
                      <button type="submit" className={buttonCls}>
                        {t(lang, "goalSave")}
                      </button>
                    </form>
                  )}
                  {i === 0 && (
                    <form action={skipTargetScore}>
                      <button type="submit" className="min-h-11 text-sm font-medium text-zinc-600 underline underline-offset-2 hover:text-brand-700 dark:text-zinc-400">
                        {t(lang, "stSkip")}
                      </button>
                    </form>
                  )}
                  {i === 1 && (
                    <form action={startPredictionTest}>
                      <button type="submit" className={buttonCls}>
                        {tf(lang, "goalAnswerN", { n: Math.min(s.needed, 60) })}
                      </button>
                    </form>
                  )}
                  {i === 2 && (
                    <a href="#mission" className={`${buttonCls} self-start`}>
                      {t(lang, "stMissionGo")}
                    </a>
                  )}
                  {i === 3 && (
                    <Link href="/mock" className={`${buttonCls} self-start`}>
                      {t(lang, "stMockGo")}
                    </Link>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
