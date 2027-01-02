"use client";

import { useState, type ReactNode } from "react";
import { t, type Lang } from "@/lib/i18n";
import { checkPractice } from "@/lib/jee/practice";
import { inputCls, secondaryButtonCls } from "@/app/ui";

const L = ["A", "B", "C", "D"];

/** One practice question. The check is plain code (lib/jee/practice.ts); nothing is saved. */
export function PracticeItem(props: { lang: Lang; n: number; level: "main" | "advanced"; kind: "one" | "multi" | "num"; answer: string | [number, number]; question: ReactNode; options?: ReactNode[]; solution: ReactNode }) {
  const { lang, n, level, kind, answer, question, options, solution } = props;
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState<"right" | "wrong" | "open" | null>(null);
  const given = kind === "num" ? typed.trim() : [...picked].sort().join(",");
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
        {n}. {t(lang, level === "main" ? "jnLevelMain" : "jnLevelAdv")} · {t(lang, kind === "one" ? "jnOne" : kind === "multi" ? "jnMulti" : "jnNum")}
      </p>
      <div className="leading-relaxed">{question}</div>
      {options ? (
        <fieldset disabled={shown !== null} className="flex flex-col gap-2">
          <legend className="sr-only">{t(lang, "jnChoose")}</legend>
          {options.map((o, i) => {
            const on = picked.includes(L[i]);
            const key = shown !== null && String(answer).split(",").includes(L[i]);
            return (
              <label
                key={L[i]}
                className={`flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 ${key ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : on && shown ? "border-red-600 bg-red-50 dark:bg-red-950/40" : on ? "border-brand-600" : "border-zinc-200 dark:border-zinc-700"}`}
              >
                <input type={kind === "multi" ? "checkbox" : "radio"} name={`p${n}`} checked={on} onChange={() => setPicked(kind === "one" ? [L[i]] : on ? picked.filter((x) => x !== L[i]) : [...picked, L[i]])} className="h-4 w-4 shrink-0" />
                <span className="font-semibold">{L[i]}</span>
                <span className="min-w-0">{o}</span>
              </label>
            );
          })}
        </fieldset>
      ) : (
        <input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={shown !== null} inputMode="decimal" maxLength={12} aria-label={t(lang, "jnNum")} className={`${inputCls} max-w-40`} />
      )}
      {shown === null ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!given} onClick={() => setShown(checkPractice(kind, answer, given) ? "right" : "wrong")} className={secondaryButtonCls}>
            {t(lang, "jnCheck")}
          </button>
          <button type="button" onClick={() => setShown("open")} className="min-h-10 px-2 text-sm underline">
            {t(lang, "jnShow")}
          </button>
        </div>
      ) : (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="font-semibold">
            {shown !== "open" && `${t(lang, shown === "right" ? "jnRight" : "jnWrong")} `}
            {t(lang, "correctAnswer")}: {typeof answer === "string" ? answer : answer[0] === answer[1] ? answer[0] : `${answer[0]} – ${answer[1]}`}
          </p>
          <div className="leading-relaxed">{solution}</div>
        </div>
      )}
    </li>
  );
}
