"use client";

import { useState, useTransition } from "react";
import type { OptionLabel } from "@/lib/types";
import { markCheck } from "@/lib/lessonMark";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls } from "@/app/ui";
import { reportLessonAction } from "./actions";

const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
type Q = { stem: string; options: Record<OptionLabel, string>; answer: OptionLabel; explanation: string };

/** The 3-question check at the end of a lesson. Marked in the browser by plain code; nothing is saved. */
export function LessonCheck({ check, lang }: { check: Q[]; lang: Lang }) {
  const [picked, setPicked] = useState<(OptionLabel | null)[]>(check.map(() => null));
  const [done, setDone] = useState(false);
  const mark = markCheck(check, picked);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{t(lang, "lessonCheck")}</h2>
      {check.map((q, i) => (
        <fieldset key={i} className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800">
          <legend className="sr-only">{tf(lang, "lessonQ", { n: i + 1 })}</legend>
          <p className="whitespace-pre-line font-medium">
            {i + 1}. {q.stem}
          </p>
          {LABELS.map((l) => {
            const state = done ? (l === q.answer ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40" : picked[i] === l ? "border-red-400 bg-red-50 dark:bg-red-950/40" : "") : "";
            return (
              <label key={l} className={`flex cursor-pointer gap-2 rounded border border-transparent px-2 py-1 ${state}`}>
                <input type="radio" name={`q${i}`} disabled={done} checked={picked[i] === l} onChange={() => setPicked((p) => p.map((x, k) => (k === i ? l : x)))} />
                <span>
                  ({l}) {q.options[l]}
                </span>
              </label>
            );
          })}
          {done && <p className="text-xs text-zinc-600 dark:text-zinc-400">{q.explanation}</p>}
        </fieldset>
      ))}
      {done ? (
        <p role="status" className="font-semibold">
          {tf(lang, "lessonScore", { c: mark.correct, n: mark.total })}
        </p>
      ) : (
        <button type="button" className={`${buttonCls} self-start`} disabled={picked.some((p) => p === null)} onClick={() => setDone(true)}>
          {t(lang, "lessonCheckBtn")}
        </button>
      )}
    </section>
  );
}

export function ReportLesson({ id, lang }: { id: string; lang: Lang }) {
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  if (sent) return <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "explainReported")}</p>;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => { await reportLessonAction(id, ""); setSent(true); })}
      className="self-start text-xs text-zinc-500 underline underline-offset-2"
    >
      {t(lang, "lessonReport")}
    </button>
  );
}
