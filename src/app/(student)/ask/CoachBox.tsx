"use client";

import { useActionState } from "react";
import { coachAction, type Guarded } from "./actions";
import { startTest } from "@/app/(student)/tests/actions";
import type { CoachView } from "@/lib/rag/server";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls } from "@/app/ui";
import { AiStatusText } from "./GroundedAnswer";

/** The study coach (agent loop with tools). Plus and Pro; the free plan sees the upgrade message. */
export function CoachBox({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState<Guarded<CoachView> | null, FormData>(coachAction, null);
  const view = state && "answer" in state ? (state as CoachView) : null;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "coachTitle2")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "coachHelp")}</p>
      <form action={action} className="flex items-stretch gap-2">
        <input name="task" required minLength={4} maxLength={400} className={`${inputCls} min-w-0 flex-1`} aria-label={t(lang, "coachTitle2")} />
        <button type="submit" disabled={pending} className={`${buttonCls} shrink-0 whitespace-nowrap`}>
          {pending ? t(lang, "coachThinking") : t(lang, "coachButton")}
        </button>
      </form>
      {state && state.status !== "ok" && <AiStatusText lang={lang} status={state.status} kind="agent" />}
      {view && (view.answer || (view.testIds ?? []).length > 0) && (
        <section aria-live="polite" className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm dark:border-brand-900 dark:bg-brand-950/30">
          {view.answer ? <p className="whitespace-pre-line">{view.answer}</p> : <p>{t(lang, "coachNoAnswer")}</p>}
          {(view.testIds ?? []).map((id) => (
            <form key={id} action={startTest}>
              <input type="hidden" name="testId" value={id} />
              <button type="submit" className={`${buttonCls} min-h-11`}>
                {t(lang, "coachStartTest")}
              </button>
            </form>
          ))}
          <p className="text-xs text-zinc-500">{t(lang, "coachDisclaimer")}</p>
        </section>
      )}
    </div>
  );
}
