import type { ReactNode } from "react";
import { FlipCards } from "./FlipCards";

/** Text with the key term in **double asterisks** shown bold (no HTML from the model is ever rendered). */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 ? <strong key={i} className="font-semibold text-brand-950 dark:text-white print:text-black">{p}</strong> : <span key={i}>{p}</span>))}</>;
}

export interface SheetFigure {
  src: string;
  caption: string;
  w: number;
  h: number;
}

/** The NCERT figure a line refers to, under the line (kept with it when printing). */
function Figures({ figs }: { figs?: SheetFigure[] }) {
  if (!figs?.length) return null;
  return (
    <span className="mt-2 flex flex-col gap-2">
      {figs.map((f) => (
        <figure key={f.src} className="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-2 dark:border-zinc-700 print:break-inside-avoid">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.src} alt={f.caption} width={f.w} height={f.h} loading="lazy" className="h-auto w-full max-w-[420px] self-center print:max-w-[300px]" />
          <figcaption className="text-xs leading-snug text-zinc-600 dark:text-zinc-400 print:text-black">{f.caption}</figcaption>
        </figure>
      ))}
    </span>
  );
}

export interface SheetViewProps {
  labels: Record<string, string>;
  chapter: string;
  subject: string;
  yearly: string | null;
  mastery: { known: number; of: number };
  ai: {
    summary: string[];
    facts: { text: string; asked: number }[];
    numbers: { what: string; value: string }[];
    mnemonics: { text: string; for: string }[];
    traps: string[];
  } | null;
  pending: boolean;
  top: { id: string; text: string; asked: number; lastAsked: number | null; known: boolean; figs?: SheetFigure[] }[];
  weak: { id: string; text: string; wrongLast: boolean; recall: number; figs?: SheetFigure[] }[];
  cards: { key: string; prompt: string; answer: string }[];
  actions: ReactNode;
  testButton: ReactNode;
}

const section = "flex flex-col gap-3 rounded-2xl border p-4 print:break-inside-avoid print:rounded-none print:border-zinc-400 print:p-2";
const head = "flex items-center gap-2 text-base font-semibold print:text-black";
const dot = (c: string) => <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${c}`} />;

export function SheetView(p: SheetViewProps) {
  const L = p.labels;
  const pct = p.mastery.of ? Math.round((p.mastery.known / p.mastery.of) * 100) : 0;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 print:max-w-none print:gap-2 print:text-[11px]">
      {/* header */}
      <section className="flex flex-col gap-3 rounded-3xl bg-brand-950 p-5 text-white print:rounded-none print:bg-white print:p-0 print:text-black">
        <p className="text-xs font-medium text-brand-200 print:text-black">{p.subject} · {L.sheetName}</p>
        <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">{p.chapter}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          {p.yearly && <span className="rounded-full bg-white/15 px-3 py-1 print:border print:border-zinc-400">{p.yearly}</span>}
          <span className="rounded-full bg-white/15 px-3 py-1 print:border print:border-zinc-400">{L.readTime}</span>
        </div>
        {p.mastery.of > 0 && (
          <div className="flex flex-col gap-1.5 print:hidden">
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-brand-100">{L.mastery}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2 print:hidden">{p.actions}</div>
      </section>

      {p.ai ? (
        <>
          <section className={`${section} border-brand-200 bg-brand-50/60 dark:border-brand-900 dark:bg-brand-950/30`}>
            <h2 className={head}>{dot("bg-brand-600")}{L.in60}</h2>
            <ol className="flex flex-col gap-2">
              {p.ai.summary.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm leading-relaxed">
                  <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white print:bg-white print:text-black">{i + 1}</span>
                  <span><Rich text={s} /></span>
                </li>
              ))}
            </ol>
          </section>

          <section className={`${section} border-emerald-200 dark:border-emerald-900`}>
            <h2 className={head}>{dot("bg-emerald-500")}{L.facts}</h2>
            <ul className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-800">
              {p.ai.facts.map((f) => (
                <li key={f.text} className="flex items-start justify-between gap-3 py-2 text-sm leading-relaxed">
                  <span><Rich text={f.text} /></span>
                  {f.asked > 0 && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">{L.askedX.replace("{n}", String(f.asked))}</span>}
                </li>
              ))}
            </ul>
          </section>

          {p.ai.numbers.length > 0 && (
            <section className={`${section} border-sky-200 dark:border-sky-900`}>
              <h2 className={head}>{dot("bg-sky-500")}{L.numbers}</h2>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 print:grid-cols-2">
                {p.ai.numbers.map((n) => (
                  <div key={n.what + n.value} className="flex items-baseline justify-between gap-3 rounded-xl bg-sky-50 px-3 py-2 text-sm dark:bg-sky-950/30 print:bg-white">
                    <dt className="text-zinc-700 dark:text-zinc-300 print:text-black">{n.what}</dt>
                    <dd className="shrink-0 font-semibold tabular-nums">{n.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {p.ai.mnemonics.length > 0 && (
            <section className={`${section} border-violet-200 dark:border-violet-900`}>
              <h2 className={head}>{dot("bg-violet-500")}{L.tricks}</h2>
              <ul className="flex flex-col gap-2">
                {p.ai.mnemonics.map((m) => (
                  <li key={m.text} className="rounded-xl bg-violet-50 p-3 dark:bg-violet-950/30 print:bg-white">
                    <p className="text-base font-semibold leading-snug text-violet-950 dark:text-violet-100 print:text-black">“{m.text}”</p>
                    <p className="mt-1 text-xs text-violet-900/80 dark:text-violet-200/80 print:text-black">{L.helps} {m.for}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.ai.traps.length > 0 && (
            <section className={`${section} border-amber-300 dark:border-amber-800`}>
              <h2 className={head}>{dot("bg-amber-500")}{L.traps}</h2>
              <ul className="flex flex-col gap-2">
                {p.ai.traps.map((t) => (
                  <li key={t} className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm leading-relaxed dark:bg-amber-950/30 print:bg-white">
                    <span aria-hidden className="font-bold text-amber-600">!</span>
                    <span><Rich text={t} /></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <section className={`${section} border-zinc-200 dark:border-zinc-800`}>
          {p.pending && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-950 dark:bg-brand-950/40 dark:text-brand-100 print:hidden">{L.writing}</p>}
          <h2 className={head}>{dot("bg-emerald-500")}{L.top}</h2>
          {p.top.length === 0 ? (
            <p className="text-sm">{L.topNone}</p>
          ) : (
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed">
              {p.top.map((l) => (
                <li key={l.id}>
                  {l.text} <span className="text-xs text-zinc-500">{l.asked > 0 ? L.askedX.replace("{n}", String(l.asked)) : ""}{l.known ? ` · ✓ ${L.known}` : ""}</span>
                  <Figures figs={l.figs} />
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section className={`${section} border-rose-200 dark:border-rose-900`}>
        <h2 className={head}>{dot("bg-rose-500")}{L.weak}</h2>
        {p.weak.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{L.weakNone}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {p.weak.map((l) => (
              <li key={l.id} className="rounded-xl bg-rose-50 p-3 text-sm leading-relaxed dark:bg-rose-950/30 print:bg-white">
                {l.text}
                <span className="mt-1 block text-xs font-medium text-rose-800 dark:text-rose-300">{l.wrongLast ? L.wrongLast : L.fading.replace("{p}", String(Math.round(l.recall * 100)))}</span>
                <Figures figs={l.figs} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.cards.length > 0 && (
        <section className={`${section} border-zinc-200 dark:border-zinc-800`}>
          <h2 className={head}>{dot("bg-zinc-500")}{L.recall}</h2>
          <FlipCards cards={p.cards} showLabel={L.tapShow} hideLabel={L.tapHide} />
        </section>
      )}

      <section className="flex flex-col gap-2 rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30 print:hidden">
        <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">{L.testHead}</p>
        <p className="text-sm text-emerald-900 dark:text-emerald-200">{L.testHelp}</p>
        {p.testButton}
      </section>
      <p className="hidden text-[10px] print:block">InfiniteMind AI · {p.chapter} · {L.footer}</p>
    </div>
  );
}
