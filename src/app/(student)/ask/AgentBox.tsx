"use client";

import { useActionState } from "react";
import Link from "next/link";
import { planAction, type Guarded } from "./actions";
import { buildTest, type BuildState } from "@/app/(student)/tests/actions";
import type { PlanView } from "@/lib/rag/server";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, ErrorText, inputCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { AiStatusText } from "./GroundedAnswer";
import { MINUTES_PER_QUESTION } from "@/config/neetPattern";

/** The conversational study agent: the student says what they want, the agent plans it, the builder makes the test. */
export function AgentBox({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState<Guarded<PlanView> | null, FormData>(planAction, null);
  const [built, build, building] = useActionState<BuildState, FormData>(buildTest, { error: null });
  const view = state && "plan" in state ? (state as PlanView) : null;
  const plan = view?.plan;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "agentHelp")}</p>
      <form action={action} className="flex flex-col gap-2 sm:flex-row">
        <input name="request" required minLength={4} maxLength={400} className={`${inputCls} flex-1`} aria-label={t(lang, "agentTitle")} />
        <button type="submit" disabled={pending} className={secondaryButtonCls}>
          {pending ? t(lang, "agentThinking") : t(lang, "agentButton")}
        </button>
      </form>

      {state && state.status !== "ok" && <AiStatusText lang={lang} status={state.status} kind="agent" />}

      {plan && (
        <section aria-live="polite" className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-sm dark:border-emerald-900 dark:bg-emerald-950/20">
          {plan.action === "unclear" && <p>{t(lang, "agentUnclear")}</p>}
          {plan.reply && <p className="font-medium">{plan.reply}</p>}
          {(plan.action === "practice" || plan.action === "revise") && (view?.chapterNames ?? []).length > 0 && (
            <p>{(view?.chapterNames ?? []).join(" · ")}</p>
          )}
          {plan.action === "practice" && (
            <form action={build} className="flex flex-col gap-2">
              <input type="hidden" name="kind" value="chapter" />
              <input type="hidden" name="count" value={plan.questions} />
              {plan.chapterIds.map((id) => (
                <input key={id} type="hidden" name="chapter" value={id} />
              ))}
              <p className="text-zinc-600 dark:text-zinc-400">{tf(lang, "agentPractice", { q: plan.questions, m: plan.questions * MINUTES_PER_QUESTION })}</p>
              <button type="submit" disabled={building} className={`${buttonCls} self-start`}>
                {t(lang, "agentStart")}
              </button>
              <ErrorText lang={lang} error={built.error} />
            </form>
          )}
          {plan.action === "revise" && (
            <div className="flex flex-wrap gap-3">
              <Link href="/cards" className={linkCls}>
                {t(lang, "agentRevise")}
              </Link>
              <Link href="/ncert/paragraphs" className={linkCls}>
                {t(lang, "agentHot")}
              </Link>
            </div>
          )}
          {plan.action === "mock" && (
            <Link href="/mock" className={linkCls}>
              {t(lang, "agentMock")}
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
