"use client";

import { useActionState } from "react";
import { askAction, type Guarded } from "./actions";
import type { TutorView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls } from "@/app/ui";
import { MathsAnswer } from "./MathsAnswer";
import { AiStatusText, GroundedAnswer } from "./GroundedAnswer";

export function AskForm({ lang, mode, jee = false }: { lang: Lang; mode: NcertTextMode; jee?: boolean }) {
  const [state, action, pending] = useActionState<Guarded<TutorView> | null, FormData>(askAction, null);
  const view = state && ("outcome" in state || "maths" in state) ? (state as TutorView) : null;
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-2">
        <textarea
          name="question"
          required
          minLength={8}
          maxLength={jee ? 1500 : 500}
          rows={jee ? 4 : 3}
          placeholder={t(lang, jee ? "jeeAskPlaceholder" : "askPlaceholder")}
          aria-label={t(lang, "askTitle")}
          className={inputCls}
        />
        <button type="submit" disabled={pending} className={`${buttonCls} self-start`}>
          {pending ? t(lang, jee ? "jeeAskThinking" : "askThinking") : t(lang, "askButton")}
        </button>
      </form>

      {state && state.status !== "ok" && <AiStatusText lang={lang} status={state.status} kind="tutor" />}

      {view?.maths && (
        <section aria-live="polite" className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <MathsAnswer lang={lang} result={view.maths} chapter={view.chapter} />
        </section>
      )}

      {view && view.outcome && (
        <section aria-live="polite" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5">
          {view.outcome.kind === "off_topic" && <p className="text-sm">{t(lang, jee ? "jeeOffTopic" : "askOffTopic")}</p>}
          {view.outcome.kind === "not_found" && <p className="text-sm">{t(lang, "askNotFound")}</p>}
          {view.outcome.kind !== "off_topic" && (
            <GroundedAnswer
              lang={lang}
              mode={mode}
              idPrefix="src"
              text={view.outcome.kind === "answer" ? view.outcome.text : undefined}
              sources={
                view.outcome.kind === "answer"
                  ? (view.sources ?? []).filter((s) => (view.outcome as { cited: number[] }).cited.includes(s.n))
                  : (view.sources ?? []).slice(0, 3)
              }
            />
          )}
          {(view.related ?? []).length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "askRelated")}</p>
              <ul className="flex flex-col gap-1 text-sm">
                {(view.related ?? []).map((q) => (
                  <li key={q.id} className="rounded-md border border-zinc-200 p-2 dark:border-zinc-800">
                    {q.year && <span className="mr-1 font-semibold">{q.year}:</span>}
                    {q.stem}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
