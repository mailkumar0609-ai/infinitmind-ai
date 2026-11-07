"use client";

import { useState } from "react";
import Link from "next/link";
import { startPredictionTest } from "@/app/(student)/tests/actions";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import type { Lang } from "@/lib/i18n";

export interface WelcomeText {
  hello: string;
  intro: string;
  days: number;
  daysLabel: string;
  teamTitle: string;
  teamHelp: string;
  team: { icon: string; name: string; does: string }[];
  loopTitle: string;
  loop: string[];
  stage: string;
  firstTitle: string;
  firstDays: { when: string; items: string[] }[];
  habitsTitle: string;
  habits: string[];
  next: string;
  back: string;
  skip: string;
  cta: "consent" | "start_test" | "today";
  ctaLabel: string;
  today: string;
}

const card = "flex flex-col gap-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-[0_2px_12px_rgba(14,20,64,0.08)] dark:border-zinc-800 dark:bg-zinc-900";
const h = "text-xl font-semibold leading-snug text-brand-950 dark:text-white";

export function WelcomeSteps({ lang, text, stepLabels }: { lang: Lang; text: WelcomeText; stepLabels: string[] }) {
  const [step, setStep] = useState(0);
  const last = 3;
  const go = (i: number) => {
    setStep(i);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const Cta = () =>
    text.cta === "start_test" ? (
      <form action={startPredictionTest} className="flex">
        <button type="submit" className={`${buttonCls} w-full justify-center sm:w-auto`}>
          {text.ctaLabel}
        </button>
      </form>
    ) : (
      <Link href={text.cta === "consent" ? "/profile" : "/today"} className={`${buttonCls} w-full justify-center text-center sm:w-auto`}>
        {text.ctaLabel}
      </Link>
    );

  return (
    <main lang={lang} className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6 sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <ol className="flex flex-1 gap-1.5" aria-label={stepLabels[step]}>
          {stepLabels.map((label, i) => (
            <li key={label} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? "bg-brand-600" : "bg-zinc-200 dark:bg-zinc-800"}`}>
              <span className="sr-only">{label}</span>
            </li>
          ))}
        </ol>
        <Link href="/today" className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-zinc-600 hover:text-brand-700 dark:text-zinc-400">
          {text.skip}
        </Link>
      </div>
      <p className="text-xs font-medium text-zinc-500" aria-live="polite">
        {stepLabels[step]}
      </p>

      {step === 0 && (
        <section className={`${card} items-start`}>
          <h1 className="text-2xl font-semibold leading-tight text-brand-950 sm:text-3xl dark:text-white">{text.hello}</h1>
          <div className="flex items-baseline gap-2">
            <span className="text-6xl font-semibold tabular-nums text-brand-600 dark:text-brand-400">{text.days}</span>
            <span className="text-base font-medium text-zinc-600 dark:text-zinc-400">{text.daysLabel}</span>
          </div>
          <p className="text-base leading-relaxed text-zinc-700 dark:text-zinc-300">{text.intro}</p>
        </section>
      )}

      {step === 1 && (
        <section className={card}>
          <h1 className={h}>{text.teamTitle}</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{text.teamHelp}</p>
          <ul className="flex flex-col gap-3">
            {text.team.map((x) => (
              <li key={x.name} className="flex gap-3 rounded-2xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm dark:bg-zinc-900">
                  {x.icon}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold text-brand-950 dark:text-white">{x.name}</span>
                  <span className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{x.does}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step === 2 && (
        <section className={card}>
          <h1 className={h}>{text.loopTitle}</h1>
          <ol className="flex flex-col gap-3">
            {text.loop.map((l, i) => (
              <li key={l} className="flex gap-3">
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <span className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{l}</span>
              </li>
            ))}
          </ol>
          <p className="rounded-2xl bg-brand-50 p-4 text-sm leading-relaxed text-brand-950 dark:bg-brand-950/50 dark:text-brand-100">{text.stage}</p>
        </section>
      )}

      {step === 3 && (
        <section className={card}>
          <h1 className={h}>{text.firstTitle}</h1>
          <ol className="flex flex-col gap-3">
            {text.firstDays.map((d) => (
              <li key={d.when} className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
                <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">{d.when}</span>
                <ul className="flex flex-col gap-1.5">
                  {d.items.map((it) => (
                    <li key={it} className="flex gap-2 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                      <span aria-hidden className="mt-0.5 text-brand-600">✓</span>
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <h2 className="pt-1 text-base font-semibold text-brand-950 dark:text-white">{text.habitsTitle}</h2>
          <ul className="flex flex-col gap-2">
            {text.habits.map((x) => (
              <li key={x} className="rounded-xl bg-zinc-50 px-3 py-2 text-sm leading-relaxed text-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300">
                {x}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-auto flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <button type="button" onClick={() => go(step - 1)} className={`${secondaryButtonCls} w-full justify-center sm:w-auto`}>
            {text.back}
          </button>
        ) : (
          <span className="hidden sm:block" />
        )}
        {step < last ? (
          <button type="button" onClick={() => go(step + 1)} className={`${buttonCls} w-full justify-center sm:w-auto`}>
            {text.next}
          </button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Cta />
            {text.cta !== "today" && (
              <Link href="/today" className={`${secondaryButtonCls} w-full justify-center text-center sm:w-auto`}>
                {text.today}
              </Link>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
