"use client";

import { useEffect, useRef, useState } from "react";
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
  swipe: string;
  cta: "consent" | "start_test" | "today";
  ctaLabel: string;
  today: string;
}

const card = "flex flex-col gap-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-[0_2px_12px_rgba(14,20,64,0.08)] dark:border-zinc-800 dark:bg-zinc-900";
const h = "text-xl font-semibold leading-snug text-brand-950 dark:text-white";

/**
 * Four slides. Phones (the app and the mobile site): swipe left / right, native scroll-snap, a hint under the slides
 * and no Next button. Wider screens: Next / Back buttons. The action buttons appear on the last slide. Space is kept
 * for the bottom tab bar on narrow screens so nothing hides under it.
 */
export function WelcomeSteps({ lang, text, stepLabels }: { lang: Lang; text: WelcomeText; stepLabels: string[] }) {
  const [step, setStep] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const last = 3;
  // the slider is as tall as the slide in view (not the tallest one), so the hint and buttons sit right under it
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const fit = () => {
      const cur = el.children[step] as HTMLElement | undefined;
      if (cur) el.style.height = `${cur.scrollHeight}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => ro.disconnect();
  }, [step]);
  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    setStep(i);
  };
  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== step) {
      setStep(Math.max(0, Math.min(last, i)));
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // an element, not a component made during render (keeps React from rebuilding it on every render)
  const cta =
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

  const slide = "w-full shrink-0 snap-center snap-always px-4";

  return (
    <main lang={lang} className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 pb-32 pt-5 sm:pt-10 md:pb-12">
      <div className="flex items-center justify-between gap-3 px-4">
        <ol className="flex flex-1 gap-1.5">
          {stepLabels.map((label, i) => (
            <li key={label} className="flex-1">
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={label}
                aria-current={i === step ? "step" : undefined}
                className={`block h-1.5 w-full rounded-full transition-colors ${i <= step ? "bg-brand-600" : "bg-zinc-200 dark:bg-zinc-800"}`}
              />
            </li>
          ))}
        </ol>
        <Link href="/today" className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-zinc-600 hover:text-brand-700 dark:text-zinc-400">
          {text.skip}
        </Link>
      </div>
      <p className="px-4 text-xs font-medium text-zinc-500" aria-live="polite">
        {stepLabels[step]}
      </p>

      <div
        ref={track}
        onScroll={onScroll}
        className="flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden transition-[height] duration-300 motion-reduce:transition-none overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className={slide} aria-hidden={step !== 0}>
          <section className={`${card} items-start`}>
            <h1 className="text-2xl font-semibold leading-tight text-brand-950 sm:text-3xl dark:text-white">{text.hello}</h1>
            <p className="flex items-baseline gap-2">
              <span className="text-6xl font-semibold tabular-nums text-brand-600 dark:text-brand-400">{text.days}</span>
              <span className="text-base font-medium text-zinc-600 dark:text-zinc-400">{text.daysLabel}</span>
            </p>
            <p className="text-base leading-relaxed text-zinc-700 dark:text-zinc-300">{text.intro}</p>
          </section>
        </div>

        <div className={slide} aria-hidden={step !== 1}>
          <section className={card}>
            <h2 className={h}>{text.teamTitle}</h2>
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
        </div>

        <div className={slide} aria-hidden={step !== 2}>
          <section className={card}>
            <h2 className={h}>{text.loopTitle}</h2>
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
        </div>

        <div className={slide} aria-hidden={step !== 3}>
          <section className={card}>
            <h2 className={h}>{text.firstTitle}</h2>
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
            <h3 className="pt-1 text-base font-semibold text-brand-950 dark:text-white">{text.habitsTitle}</h3>
            <ul className="flex flex-col gap-2">
              {text.habits.map((x) => (
                <li key={x} className="rounded-xl bg-zinc-50 px-3 py-2 text-sm leading-relaxed text-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300">
                  {x}
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-2 pt-2 sm:flex-row">
              {cta}
              {text.cta !== "today" && (
                <Link href="/today" className={`${secondaryButtonCls} w-full justify-center text-center sm:w-auto`}>
                  {text.today}
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* phones: swipe hint; wider screens: Back / Next */}
      {step < last && (
        <p className="flex items-center justify-center gap-2 px-4 text-sm font-medium text-zinc-500 sm:hidden" aria-hidden>
          {text.swipe}
          <span className="motion-safe:animate-pulse">→</span>
        </p>
      )}
      <div className="hidden items-center justify-between gap-2 px-4 sm:flex">
        {step > 0 ? (
          <button type="button" onClick={() => go(step - 1)} className={secondaryButtonCls}>
            {text.back}
          </button>
        ) : (
          <span />
        )}
        {step < last && (
          <button type="button" onClick={() => go(step + 1)} className={buttonCls}>
            {text.next}
          </button>
        )}
      </div>
    </main>
  );
}
