"use client";

import { useState, useTransition } from "react";
import { explainAction, reportExplanationAction, type Guarded } from "./actions";
import type { ExplanationView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, type Lang } from "@/lib/i18n";
import { secondaryButtonCls } from "@/app/ui";
import { AiStatusText, GroundedAnswer } from "./GroundedAnswer";

/** Report card: an NCERT-grounded explanation of one question, written on demand (or served from the shared cache). */
export function ExplainButton({ attemptId, questionId, lang, mode }: { attemptId: string; questionId: string; lang: Lang; mode: NcertTextMode }) {
  const [view, setView] = useState<Guarded<ExplanationView> | null>(null);
  const [reported, setReported] = useState(false);
  const [pending, start] = useTransition();

  if (!view) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setView(await explainAction(attemptId, questionId)))}
        className={`${secondaryButtonCls} self-start text-xs`}
      >
        {pending ? t(lang, "explainLoading") : t(lang, "explainButton")}
      </button>
    );
  }
  if (view.status === "none") return <p className="text-xs text-zinc-500">{t(lang, "explainNone")}</p>;
  if (view.status !== "ok") return <AiStatusText lang={lang} status={view.status} kind="explain" />;
  const v = view as ExplanationView;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-emerald-200 p-3 text-sm dark:border-emerald-900">
      <GroundedAnswer lang={lang} mode={mode} idPrefix={`ex-${questionId}`} text={v.body} sources={v.sources ?? []} />
      {v.id &&
        (reported ? (
          <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
            {t(lang, "explainReported")}
          </p>
        ) : (
          <button
            type="button"
            onClick={() =>
              start(async () => {
                await reportExplanationAction(v.id!, "");
                setReported(true);
              })
            }
            className="self-start text-xs text-zinc-500 underline underline-offset-2"
          >
            {t(lang, "explainReport")}
          </button>
        ))}
    </div>
  );
}
