"use client";

import { startTransition, useActionState, useState } from "react";
import { CHANCE_HELD, JEE_CATEGORIES, type Chance } from "@/lib/admissions/josaa";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { buttonCls, inputCls } from "@/app/ui";
import { findJeeColleges, type JeeCollegesState } from "./actions";

const field = "flex min-w-0 flex-col gap-1 text-sm font-medium";
const num = (n: number) => n.toLocaleString("en-IN");
const TONE: Record<Chance, string> = {
  high: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  good: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  maybe: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  low: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
};
/** "Civil Engineering (4 Years, Bachelor of Technology)" → name and the part in the last brackets. */
const splitProgram = (p: string) => {
  const m = p.match(/^(.*?)\s*\((\d Years?,.*)\)$/);
  return m ? { name: m[1], degree: m[2] } : { name: p, degree: "" };
};

export function JeeColleges({ lang, states, years }: { lang: Lang; states: string[]; years: [number, number] }) {
  const [exam, setExam] = useState<"main" | "advanced">("main");
  const [category, setCategory] = useState("OPEN");
  const [state, action, pending] = useActionState<JeeCollegesState, FormData>(findJeeColleges, {});
  return (
    <div className="flex flex-col gap-6">
      {/* onSubmit instead of action: React clears a form after its action, and the student wants to change one value and look again */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => action(fd));
        }}
        className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <fieldset className="flex flex-col gap-2 text-sm sm:col-span-2">
          <legend className="mb-1 font-medium">{t(lang, "jcoWhich")}</legend>
          {(["main", "advanced"] as const).map((x) => (
            <label key={x} className="flex min-h-9 items-center gap-2">
              <input type="radio" name="exam" value={x} checked={exam === x} onChange={() => setExam(x)} className="h-4 w-4" />
              {t(lang, x === "main" ? "jcoMain" : "jcoAdvanced")}
            </label>
          ))}
        </fieldset>
        <label className={field}>
          {t(lang, exam === "main" ? "jcoRankMain" : "jcoRankAdv")}
          <input name="rank" inputMode="numeric" className={inputCls} placeholder="25000" autoComplete="off" />
        </label>
        {exam === "main" && (
          <label className={field}>
            {t(lang, "jcoPercentile")}
            <input name="percentile" inputMode="decimal" className={inputCls} placeholder="98.5" autoComplete="off" />
          </label>
        )}
        <label className={field}>
          {t(lang, "collegesCategory")}
          <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            {JEE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === "OPEN" ? t(lang, "jcoGeneral") : c}
              </option>
            ))}
          </select>
        </label>
        {category !== "OPEN" && (
          <label className={field}>
            {tf(lang, "jcoCatRank", { c: category })}
            <input name="categoryRank" inputMode="numeric" className={inputCls} autoComplete="off" />
          </label>
        )}
        <label className={field}>
          {t(lang, "jcoState")}
          <select name="state" required defaultValue="" className={inputCls}>
            <option value="" disabled>
              {t(lang, "jcoPick")}
            </option>
            {states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          {t(lang, "jcoGender")}
          <select name="gender" className={inputCls}>
            <option value="other">{t(lang, "jcoGenderNeutral")}</option>
            <option value="female">{t(lang, "jcoGenderFemale")}</option>
          </select>
        </label>
        {exam === "main" && (
          <label className={field}>
            {t(lang, "jcoKind")}
            <select name="kind" className={inputCls}>
              <option value="">{t(lang, "jcoKindAll")}</option>
              <option value="NIT">NIT, IIEST</option>
              <option value="IIIT">IIIT</option>
              <option value="GFTI">{t(lang, "jcoKindOther")}</option>
            </select>
          </label>
        )}
        <label className={field}>
          {t(lang, "jcoBranch")}
          <input name="branch" maxLength={60} className={inputCls} placeholder="computer science" autoComplete="off" />
        </label>
        <label className={field}>
          {t(lang, "jcoPwd")}
          <input name="pwdRank" inputMode="numeric" className={inputCls} autoComplete="off" />
        </label>
        <button type="submit" disabled={pending} className={`${buttonCls} self-end sm:col-span-2 sm:justify-self-start`}>
          {t(lang, pending ? "jcoSearching" : "collegesShow")}
        </button>
      </form>

      <div aria-live="polite" className="flex flex-col gap-5">
        {state.error && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, state.error)}</p>}
        {state.groups && state.rank && (
          <>
            {state.estimated && <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">{tf(lang, "jcoEstimated", { r: num(state.rank) })}</p>}
            {state.onlyOpen && <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "jcoOnlyOpen")}</p>}
            {state.groups.length === 0 && <p className="text-sm">{t(lang, "jcoNone")}</p>}
            {state.groups.map((g) => (
              <section key={g.chance} className="flex flex-col gap-2">
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-brand-950 dark:text-white">
                  <span className={`rounded-full px-3 py-1 text-sm ${TONE[g.chance]}`}>{t(lang, `jcoC_${g.chance}` as MsgKey)}</span>
                  <span className="text-base tabular-nums">{tf(lang, "jcoCount", { n: g.total })}</span>
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jcoHeld", { p: CHANCE_HELD[g.chance] })}</p>
                <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                  {g.seats.map((r) => {
                    const p = splitProgram(r.program);
                    return (
                      <li key={`${r.institute}|${r.program}`} className="flex flex-col gap-0.5 py-3 text-sm [overflow-wrap:anywhere]">
                        <span className="font-medium">{p.name}</span>
                        <span>{r.institute}</span>
                        <span className="text-xs text-zinc-600 dark:text-zinc-400">
                          {tf(lang, "jcoClosing", { a: years[0], x: num(r.closing) })}
                          {r.before !== null && `, ${years[1]}: ${num(r.before)}`} · {r.seat}
                          {r.femaleSeat && ` · ${t(lang, "jcoFemaleSeat")}`}
                          {r.quota !== "AI" && ` · ${t(lang, r.quota === "OS" ? "jcoOther" : "jcoHome")}`}
                          {p.degree && ` · ${p.degree}`}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {g.total > g.seats.length && <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jcoMore", { n: g.seats.length })}</p>}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
