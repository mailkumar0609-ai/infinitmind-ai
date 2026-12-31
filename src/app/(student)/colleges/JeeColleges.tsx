"use client";

import { startTransition, useActionState, useRef, useState, useSyncExternalStore } from "react";
import { CHANCE_HELD, CHANCE_HELD_PAPER2, JEE_CATEGORIES, RANK_LISTS, type Chance, type RankList } from "@/lib/admissions/josaa";
import { BIHAR_CATEGORIES, FIT_HELD, type Fit } from "@/lib/admissions/otherSeats";
import { readRemembered, writeRemembered, type Remembered } from "@/lib/admissions/remember";
import { STATE_ROUTES } from "@/config/stateCounselling";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { buttonCls, inputCls, linkCls } from "@/app/ui";
import { findJeeColleges, type JeeCollegesState } from "./actions";

const field = "flex min-w-0 flex-col gap-1 text-sm font-medium";
const small = "text-xs text-zinc-600 dark:text-zinc-400";
const num = (n: number) => n.toLocaleString("en-IN");
const TONE: Record<Chance, string> = {
  high: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  good: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  maybe: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  low: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
};
const FIT_TONE: Record<Fit, string> = { clear: TONE.high, inside: TONE.maybe, near: TONE.low };
/** "Civil Engineering (4 Years, Bachelor of Technology)" → name and the part in the last brackets. */
const splitProgram = (p: string) => {
  const m = p.match(/^(.*?)\s*\((\d Years?,.*)\)$/);
  return m ? { name: m[1], degree: m[2] } : { name: p, degree: "" };
};

interface Props {
  lang: Lang;
  states: string[];
  years: [number, number];
  /** Key for what this browser remembers. */
  userId: string;
  /** Marks from a full mock test, when the student came from its report. */
  marks?: string;
}

const never = () => () => {};
/** Waits for the browser, so that a remembered form starts filled in instead of changing under the student's hands. */
export function JeeColleges(props: Props) {
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  return inBrowser ? <Predictor {...props} /> : <p className="text-sm">…</p>;
}

function Predictor({ lang, states, years, userId, marks }: Props) {
  const [saved] = useState<Remembered | null>(() => readRemembered(userId));
  const [start] = useState<Remembered>(() => (marks ? { ...saved, exam: "main", rank: "", percentile: "", marks } : (saved ?? {})));
  const [exam, setExam] = useState<RankList>(() => RANK_LISTS.find((x) => x === start.exam) ?? "main");
  const [category, setCategory] = useState(start.category ?? "OPEN");
  const [home, setHome] = useState(start.state ?? "");
  const [remember, setRemember] = useState(saved !== null);
  const [notKept, setNotKept] = useState(false);
  const [state, action, pending] = useActionState<JeeCollegesState, FormData>(findJeeColleges, {});
  const form = useRef<HTMLFormElement>(null);
  const search = (use: "mid" | "best" | "worst") => {
    const fd = new FormData(form.current!);
    if (remember) setNotKept(!writeRemembered(userId, fd));
    fd.delete("remember");
    fd.set("use", use);
    startTransition(() => action(fd));
  };
  const text = (name: keyof Remembered, label: string, placeholder?: string, mode: "numeric" | "decimal" | "text" = "numeric") => (
    <label className={field}>
      {label}
      <input name={name} inputMode={mode} defaultValue={start[name] ?? ""} maxLength={60} className={inputCls} placeholder={placeholder} autoComplete="off" />
    </label>
  );
  const paper2 = state.exam === "arch" || state.exam === "plan";

  return (
    <div className="flex flex-col gap-6">
      {/* onSubmit instead of action: React clears a form after its action, and the student wants to change one value and look again */}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          search("mid");
        }}
        className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <fieldset className="flex flex-col gap-2 text-sm sm:col-span-2">
          <legend className="mb-1 font-medium">{t(lang, "jcoWhich")}</legend>
          {RANK_LISTS.map((x) => (
            <label key={x} className="flex min-h-9 items-center gap-2">
              <input type="radio" name="exam" value={x} checked={exam === x} onChange={() => setExam(x)} className="h-4 w-4 shrink-0" />
              {t(lang, `jcoX_${x}` as MsgKey)}
            </label>
          ))}
        </fieldset>
        {text("rank", t(lang, `jcoR_${exam}` as MsgKey), exam === "main" || exam === "advanced" ? "25000" : "600")}
        {exam === "main" && text("percentile", t(lang, "jcoPercentile"), "98.5", "decimal")}
        {exam === "main" && text("marks", t(lang, "jcoMarks"), "145")}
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
        {category !== "OPEN" && text("categoryRank", tf(lang, "jcoCatRank", { c: category }))}
        <label className={field}>
          {t(lang, "jcoState")}
          <select name="state" required value={home} onChange={(e) => setHome(e.target.value)} className={inputCls}>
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
          <select name="gender" defaultValue={start.gender ?? "other"} className={inputCls}>
            <option value="other">{t(lang, "jcoGenderNeutral")}</option>
            <option value="female">{t(lang, "jcoGenderFemale")}</option>
          </select>
        </label>
        {exam === "main" && (
          <label className={field}>
            {t(lang, "jcoKind")}
            <select name="kind" defaultValue={start.kind ?? ""} className={inputCls}>
              <option value="">{t(lang, "jcoKindAll")}</option>
              <option value="NIT">NIT, IIEST</option>
              <option value="IIIT">IIIT</option>
              <option value="GFTI">{t(lang, "jcoKindOther")}</option>
            </select>
          </label>
        )}
        {text("branch", t(lang, "jcoBranch"), "computer science", "text")}
        <label className={field}>
          {t(lang, "jcoPwd")}
          <input name="pwdRank" inputMode="numeric" className={inputCls} autoComplete="off" />
        </label>
        {home === "Bihar" && exam === "main" && (
          <fieldset className="grid gap-4 rounded-xl border border-zinc-200 p-3 sm:col-span-2 sm:grid-cols-3 dark:border-zinc-800">
            <legend className="px-1 text-sm font-medium">{t(lang, "jcoBihar")}</legend>
            <p className={`${small} sm:col-span-3`}>{t(lang, "jcoBiharHelp")}</p>
            {text("biharRank", t(lang, "jcoBiharRank"))}
            <label className={field}>
              {t(lang, "jcoBiharCat")}
              <select name="biharCategory" defaultValue={start.biharCategory ?? "OPEN"} className={inputCls}>
                {BIHAR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "OPEN" ? "UR" : c}
                  </option>
                ))}
              </select>
            </label>
            {text("biharCategoryRank", t(lang, "jcoBiharCatRank"))}
          </fieldset>
        )}
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="remember"
            checked={remember}
            onChange={(e) => {
              setRemember(e.target.checked);
              setNotKept(false);
              if (!e.target.checked) writeRemembered(userId, null);
            }}
            className="mt-1 h-4 w-4 shrink-0"
          />
          <span>
            {t(lang, "jcoRemember")}
            <span className={`block ${small}`}>{t(lang, notKept ? "jcoRememberFail" : "jcoRememberHelp")}</span>
          </span>
        </label>
        <button type="submit" disabled={pending} className={`${buttonCls} self-end sm:col-span-2 sm:justify-self-start`}>
          {t(lang, pending ? "jcoSearching" : "collegesShow")}
        </button>
      </form>

      <div aria-live="polite" className="flex flex-col gap-5">
        {state.error && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, state.error)}</p>}
        {state.groups && state.rank && (
          <>
            {state.range && (
              <div className="flex flex-col gap-3 rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">
                <p>
                  {state.range.from === "marks"
                    ? tf(lang, "jcoFromMarks", { a: state.range.pLow!, b: state.range.pHigh!, x: num(state.range.best), y: num(state.range.worst) })
                    : tf(lang, "jcoFromPct", { x: num(state.range.best), y: num(state.range.worst) })}
                </p>
                <p>{tf(lang, "jcoUsing", { r: num(state.rank) })}</p>
                {state.range.from === "marks" && (
                  <div className="flex flex-wrap gap-2">
                    {(["best", "mid", "worst"] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        disabled={pending}
                        aria-pressed={state.rank === state.range![u]}
                        onClick={() => search(u)}
                        className="min-h-10 rounded-full border border-sky-300 px-3 text-sm font-medium aria-pressed:bg-sky-700 aria-pressed:text-white dark:border-sky-800"
                      >
                        {t(lang, `jcoU_${u}` as MsgKey)}: {num(state.range![u])}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {state.exam === "advanced" && <p className={small}>{t(lang, "jcoAat")}</p>}
            {state.onlyOpen && <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "jcoOnlyOpen")}</p>}
            <h2 className="text-xl font-semibold text-brand-950 dark:text-white">{t(lang, "jcoJosaa")}</h2>
            {state.groups.length === 0 && <p className="text-sm">{t(lang, "jcoNone")}</p>}
            {state.groups.map((g) => (
              <section key={g.chance} className="flex flex-col gap-2">
                <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-brand-950 dark:text-white">
                  <span className={`rounded-full px-3 py-1 text-sm ${TONE[g.chance]}`}>{t(lang, `jcoC_${g.chance}` as MsgKey)}</span>
                  <span className="text-base tabular-nums">{tf(lang, "jcoCount", { n: g.total })}</span>
                </h3>
                <p className={small}>{tf(lang, "jcoHeld", { p: (paper2 ? CHANCE_HELD_PAPER2[g.chance] : null) ?? CHANCE_HELD[g.chance] })}</p>
                <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                  {g.seats.map((r) => {
                    const p = splitProgram(r.program);
                    return (
                      <li key={`${r.institute}|${r.program}`} className="flex flex-col gap-0.5 py-3 text-sm [overflow-wrap:anywhere]">
                        <span className="font-medium">{p.name}</span>
                        <span>{r.institute}</span>
                        <span className={small}>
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
                {g.total > g.seats.length && <p className={small}>{tf(lang, "jcoMore", { n: g.seats.length })}</p>}
              </section>
            ))}
            {state.exam !== "advanced" && <Others lang={lang} state={state} />}
          </>
        )}
      </div>
    </div>
  );
}

/** CSAB special rounds and state counsellings: one closed list per source, the student's own state first. */
function Others({ lang, state }: { lang: Lang; state: JeeCollegesState }) {
  const own = state.others?.some((o) => o.source.state === state.state);
  const route = STATE_ROUTES[state.state ?? ""];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold text-brand-950 dark:text-white">{t(lang, "jcoOthers")}</h2>
      <p className={small}>{t(lang, "jcoOthersHelp")}</p>
      {state.state === "Bihar" && state.exam === "main" && !own && <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "jcoBiharNeed")}</p>}
      {route && (
        <p className="rounded-md bg-zinc-100 p-3 text-sm dark:bg-zinc-800/60">
          {tf(lang, `jcoRoute_${route.by}` as MsgKey, { s: state.state!, n: route.name })}{" "}
          {route.url && (
            <a href={route.url} className={linkCls} target="_blank" rel="noopener noreferrer">
              {route.url.replace("https://", "")}
            </a>
          )}
        </p>
      )}
      {!route && !own && state.state !== "Bihar" && <p className="rounded-md bg-zinc-100 p-3 text-sm dark:bg-zinc-800/60">{tf(lang, "jcoRouteUnknown", { s: state.state! })}</p>}
      {state.others?.map((o) => (
        <details key={o.source.id} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="cursor-pointer text-sm font-semibold">
            {t(lang, `jcoS_${o.source.id}` as MsgKey)} · <span className="tabular-nums">{tf(lang, "jcoCount", { n: o.total })}</span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <p className={small}>
              {t(lang, `jcoN_${o.source.id}` as MsgKey)} {tf(lang, "jcoYear", { y: o.source.year })}{" "}
              <a href={o.source.url} className={linkCls} target="_blank" rel="noopener noreferrer">
                {o.source.url.replace("https://", "")}
              </a>
            </p>
            {o.groups.map((g) => (
              <div key={g.fit} className="flex flex-col gap-1">
                <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className={`rounded-full px-3 py-1 ${FIT_TONE[g.fit]}`}>{t(lang, `jcoF_${g.fit}` as MsgKey)}</span>
                  <span className="tabular-nums">{tf(lang, "jcoCount", { n: g.total })}</span>
                </h3>
                <p className={small}>{o.source.id === "odisha" || o.source.id === "bihar" ? t(lang, "jcoUntested") : tf(lang, "jcoHeld", { p: FIT_HELD[g.fit] })}</p>
                <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                  {g.seats.map((r) => {
                    const p = splitProgram(r.program);
                    return (
                      <li key={`${r.institute}|${r.program}`} className="flex flex-col gap-0.5 py-2 text-sm [overflow-wrap:anywhere]">
                        <span className="font-medium">{p.name}</span>
                        <span>{r.institute}</span>
                        <span className={small}>
                          {r.closing === 0 ? t(lang, "jcoAnyRank") : tf(lang, "jcoClosing", { a: o.source.year, x: num(r.closing) })} · {r.seat}
                          {r.femaleSeat && ` · ${t(lang, "jcoFemaleSeat")}`}
                          {r.quota !== "AI" && ` · ${t(lang, r.quota === "OS" ? "jcoOther" : "jcoHome")}`}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {g.total > g.seats.length && <p className={small}>{tf(lang, "jcoMore", { n: g.seats.length })}</p>}
              </div>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}
