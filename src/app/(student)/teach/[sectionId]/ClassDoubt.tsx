"use client";

import { useActionState, useEffect } from "react";
import type { TutorView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";
import { AiStatusText, GroundedAnswer } from "../../ask/GroundedAnswer";
import type { Guarded } from "../../ask/actions";
import { classDoubtAction } from "../actions";

/** "Ask a doubt" inside the class: the teacher pauses while the box is open; the answer cites NCERT like the Ask page. */
export function ClassDoubt({ lang, mode, sectionId, open, setOpen }: { lang: Lang; mode: NcertTextMode; sectionId: string; open: boolean; setOpen: (v: boolean) => void }) {
  const [state, action, pending] = useActionState<Guarded<TutorView> | null, FormData>(classDoubtAction, null);
  const view = state && "outcome" in state ? (state as TutorView) : null;
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, setOpen]);
  if (!open) {
    return (
      <button type="button" className={secondaryButtonCls} onClick={() => setOpen(true)}>
        {t(lang, "classDoubt")}
      </button>
    );
  }
  return (
    <section aria-label={t(lang, "classDoubt")} className="flex w-full flex-col gap-3 rounded-2xl border border-brand-200 bg-white p-4 dark:border-brand-800 dark:bg-zinc-900">
      <p className="text-sm font-semibold">{t(lang, "classDoubtTitle")}</p>
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="section" value={sectionId} />
        <textarea name="question" required minLength={5} maxLength={400} rows={2} placeholder={t(lang, "askPlaceholder")} aria-label={t(lang, "classDoubt")} className={inputCls} />
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className={buttonCls}>
            {pending ? t(lang, "askThinking") : t(lang, "askButton")}
          </button>
          <button type="button" className={secondaryButtonCls} onClick={() => setOpen(false)}>
            {t(lang, "classDoubtBack")}
          </button>
        </div>
      </form>
      {state && state.status !== "ok" && <AiStatusText lang={lang} status={state.status} kind="tutor" />}
      {view?.outcome && (
        <div aria-live="polite" className="flex flex-col gap-3 text-base">
          {view.outcome.kind === "off_topic" && <p className="text-sm">{t(lang, "askOffTopic")}</p>}
          {view.outcome.kind === "not_found" && <p className="text-sm">{t(lang, "askNotFound")}</p>}
          {view.outcome.kind !== "off_topic" && (
            <GroundedAnswer
              lang={lang}
              mode={mode}
              idPrefix="cd"
              text={view.outcome.kind === "answer" ? view.outcome.text : undefined}
              sources={view.outcome.kind === "answer" ? (view.sources ?? []).filter((s) => (view.outcome as { cited: number[] }).cited.includes(s.n)) : (view.sources ?? []).slice(0, 3)}
            />
          )}
        </div>
      )}
    </section>
  );
}
