"use client";

import { useActionState } from "react";
import Link from "next/link";
import { generateAction, type GenerateState } from "@/app/admin/actions";
import type { SectionChoice } from "@/lib/admin/generation";
import { buttonCls, inputCls, linkCls } from "@/app/ui";

const initial: GenerateState = { ran: false, created: 0, autoApproved: 0, rejected: [] };

export function GenerateForm(props: { sections: SectionChoice[]; defaultSection: string; disabled: boolean }) {
  const [state, action, pending] = useActionState(generateAction, initial);
  const byChapter = new Map<string, SectionChoice[]>();
  for (const s of props.sections) byChapter.set(s.chapterName, [...(byChapter.get(s.chapterName) ?? []), s]);

  return (
    <form action={action} className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <label className="flex flex-col gap-1 text-sm font-medium">
        NCERT section
        <select name="section" defaultValue={props.defaultSection} className={inputCls}>
          {[...byChapter].map(([chapter, list]) => (
            <optgroup key={chapter} label={chapter}>
              {list.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.heading} ({s.passages} passage{s.passages > 1 ? "s" : ""}, {s.generated} generated
                  {s.forecast !== null ? `, ${Math.round(s.forecast * 100)}%` : ""})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Style
          <select name="style" defaultValue="direct" className={inputCls}>
            <option value="direct">Direct</option>
            <option value="statement-based">Statement-based</option>
            <option value="assertion-reason">Assertion–Reason</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Difficulty
          <select name="difficulty" defaultValue="medium" className={inputCls}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          How many
          <select name="count" defaultValue="3" className={inputCls}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" disabled={pending || props.disabled} className={`${buttonCls} self-start`}>
        {pending ? "Writing questions… (about 20–40 s)" : "Generate drafts"}
      </button>
      {state.ran && (
        <div className="text-sm" role="status">
          {state.error ? (
            <p className="text-red-700 dark:text-red-400">{state.error}</p>
          ) : (
            <p>
              {state.created} question(s) saved: {state.autoApproved} passed every automatic check and are live; {state.created - state.autoApproved} held back as drafts.{" "}
              {state.created > 0 && (
                <Link href="/admin/review" className={linkCls}>
                  Review now
                </Link>
              )}
            </p>
          )}
          {state.rejected.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-zinc-600 dark:text-zinc-400">
              {state.rejected.map((r, i) => (
                <li key={i}>
                  Dropped: {r.reason}
                  {r.stem ? ` — “${r.stem.slice(0, 80)}…”` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
