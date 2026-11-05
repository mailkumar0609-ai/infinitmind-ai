"use client";

import { useState } from "react";
import { DEMO_QUESTION } from "@/config/demo";
import { demoScore } from "@/lib/demoMark";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import type { OptionLabel } from "@/lib/types";

/** One practice question marked by the app's own rules (+4 / −1 / 0). Nothing is sent anywhere. */
export function DemoQuestion() {
  const [chosen, setChosen] = useState<OptionLabel | null>(null);
  const [done, setDone] = useState(false);
  const labels = Object.keys(DEMO_QUESTION.options) as OptionLabel[];
  const score = done ? demoScore(DEMO_QUESTION.answer, chosen) : null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base">{DEMO_QUESTION.stem}</p>
      <fieldset className="flex flex-col gap-2" disabled={done}>
        <legend className="sr-only">Answer options</legend>
        {labels.map((l) => (
          <label
            key={l}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 text-base ${
              done && l === DEMO_QUESTION.answer
                ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950"
                : done && l === chosen
                  ? "border-red-600 bg-red-50 dark:bg-red-950"
                  : "border-zinc-300 dark:border-zinc-700"
            }`}
          >
            <input type="radio" name="demo-answer" value={l} checked={chosen === l} onChange={() => setChosen(l)} />
            <span>
              ({l}) {DEMO_QUESTION.options[l]}
            </span>
          </label>
        ))}
      </fieldset>
      {!done ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonCls} disabled={chosen === null} onClick={() => setDone(true)}>
            Check my answer
          </button>
          <button type="button" className={secondaryButtonCls} onClick={() => { setChosen(null); setDone(true); }}>
            Skip (0 marks)
          </button>
        </div>
      ) : (
        <div role="status" className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="font-semibold">
            {score === 4 ? "Correct: +4" : score === -1 ? "Not this one: −1" : "Skipped: 0"}
            {score !== 4 && ` (the answer is ${DEMO_QUESTION.answer})`}
          </p>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{DEMO_QUESTION.explanation}</p>
          <button type="button" className={secondaryButtonCls} onClick={() => { setChosen(null); setDone(false); }}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
