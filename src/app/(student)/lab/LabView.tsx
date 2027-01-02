"use client";

import { useEffect, useState } from "react";
import { labById, startValues } from "@/lib/labs/defs";
import { t, tf, type Lang } from "@/lib/i18n";
import { PICTURES } from "./Pictures";

/** One hands-on concept: move a control, watch the picture, make three things happen. */
export function LabView({ lang, id }: { lang: Lang; id: string }) {
  const lab = labById(id)!;
  const [v, setV] = useState(() => startValues(lab));
  const [done, setDone] = useState<number[]>([]);
  const [s, setS] = useState(0);

  useEffect(() => {
    if (!lab.moves || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const from = performance.now();
    const run = (now: number) => {
      setS((now - from) / 1000);
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [lab.moves]);

  const set = (key: string, value: number) => {
    const next = { ...v, [key]: value };
    setV(next);
    setDone((d) => [...new Set([...d, ...lab.tasks.flatMap((x, i) => (x.done(next) ? [i] : []))])]);
  };
  const Picture = PICTURES[lab.id];
  return (
    <div className="flex flex-col gap-5">
      <svg viewBox="0 0 320 200" role="img" aria-label={lab.title[lang]} className="w-full rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <Picture v={v} s={s} />
      </svg>
      <dl className="grid grid-cols-1 gap-x-6 text-sm sm:grid-cols-2">
        {lab.read(v).map(([name, value]) => (
          <div key={name.en} className="flex items-baseline justify-between gap-3 border-b border-zinc-200 py-1.5 dark:border-zinc-800">
            <dt className="text-zinc-600 dark:text-zinc-400">{name[lang]}</dt>
            <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-4">
        {lab.controls.map((c) =>
          c.choices ? (
            <fieldset key={c.key} className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium">{c.label[lang]}</legend>
              <div className="flex flex-wrap gap-2">
                {c.choices.map((x, i) => (
                  <button key={x.en} type="button" aria-pressed={v[c.key] === i} onClick={() => set(c.key, i)} className={`min-h-11 rounded-xl border-2 px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${v[c.key] === i ? "border-brand-600 bg-brand-50 dark:bg-brand-950/50" : "border-zinc-300 dark:border-zinc-700"}`}>
                    {x[lang]}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : (
            <label key={c.key} className="flex flex-col gap-1 text-sm font-medium">
              <span className="flex justify-between gap-3">
                {c.label[lang]}
                <output className="shrink-0 tabular-nums">
                  {Number(v[c.key].toFixed(2))} {c.unit}
                </output>
              </span>
              <input type="range" min={c.min} max={c.max} step={c.step} value={v[c.key]} onChange={(e) => set(c.key, Number(e.target.value))} className="h-11 w-full accent-brand-600" />
            </label>
          ),
        )}
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "lbTry")}</h2>
        <ol className="flex flex-col gap-2 text-sm leading-relaxed">
          {lab.tasks.map((x, i) => (
            <li key={x.text.en} className={`flex gap-3 rounded-xl border p-3 ${done.includes(i) ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40" : "border-zinc-200 dark:border-zinc-800"}`}>
              <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done.includes(i) ? "bg-emerald-600 text-white" : "bg-zinc-200 dark:bg-zinc-800"}`}>{done.includes(i) ? "✓" : i + 1}</span>
              <span>{x.text[lang]}</span>
            </li>
          ))}
        </ol>
        <p role="status" className="text-sm font-semibold">{done.length === lab.tasks.length ? t(lang, "lbAllDone") : done.length > 0 ? tf(lang, "lbDone", { n: done.length, m: lab.tasks.length }) : ""}</p>
      </section>
      <p className="rounded-xl bg-sky-50 p-3 text-sm leading-relaxed dark:bg-sky-950/40">{lab.idea[lang]}</p>
    </div>
  );
}
