import Link from "next/link";
import { t, tf, type Lang } from "@/lib/i18n";
import { STATUS_CLS } from "@/app/ui";
import { ncertExcerpt } from "@/lib/ncertText";
import type { NcertTextMode } from "@/config/content";
import type { NoteLine, NoteSection } from "@/lib/notes";
import { splitEquations } from "@/lib/ncertEquations";

/** Text with NCERT equation images in place (images are black on white: inverted in dark mode). */
function Rich({ text, mode }: { text: string; mode: NcertTextMode }) {
  return (
    <>
      {splitEquations(text).map((p, i) =>
        "t" in p ? (
          <span key={i}>{ncertExcerpt(p.t, mode)}</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={`/ncert-eq/${p.chapter}/${p.eq}.webp`}
            alt={`Equation (${p.eq})`}
            loading="lazy"
            style={{ width: p.w ? `${Math.round(p.w * 0.74)}px` : undefined }}
            className="my-2 block h-auto max-w-full rounded-md bg-white p-1 dark:invert"
          />
        ),
      )}
    </>
  );
}

export type FigMap = Record<string, { caption: string; w: number; h: number; labels?: string[] }>;

/** An NCERT figure (cut from the page) with its caption; coloured, so it sits on white in dark mode too. */
export function Figure({ chapter, n, fig }: { chapter: string; n: string; fig: { caption: string; w: number; h: number } }) {
  return (
    <figure className="flex flex-col items-center gap-2 rounded-2xl bg-white p-3 ring-1 ring-zinc-200 dark:ring-zinc-700">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ncert-fig/${chapter}/${n}.webp`} alt={fig.caption} width={fig.w} height={fig.h} loading="lazy" className="h-auto w-full max-w-[560px]" />
      {/* the printed caption is usually part of the picture; keep the text for screen readers */}
      <figcaption className="sr-only">{fig.caption}</figcaption>
    </figure>
  );
}

const body = "text-[17px] leading-[1.8] text-zinc-800 dark:text-zinc-200";

function Tag({ lang, n }: { lang: Lang; n: number }) {
  return (
    <span className="ml-1.5 inline-flex translate-y-[-1px] items-center rounded-md bg-amber-100 px-1.5 py-0.5 align-middle font-[Sora,system-ui,sans-serif] text-[11px] font-semibold text-amber-900 dark:bg-amber-900/60 dark:text-amber-100">
      {tf(lang, "askedBadge", { n })}
    </span>
  );
}

/** One line of text, styled by importance (gold = asked most) and, if asked for, the student's own progress colour. */
function Line({ l, lang, mode, marks }: { l: NoteLine; lang: Lang; mode: NcertTextMode; marks: boolean }) {
  const gold = l.tier === "gold";
  const cls = [
    marks ? `rounded px-0.5 ${STATUS_CLS[l.status]}` : "",
    !marks && gold ? "bg-amber-100/70 decoration-amber-400 dark:bg-amber-500/15" : "",
    gold ? "font-medium text-zinc-950 dark:text-white" : "",
  ].join(" ");
  return (
    <span className={cls}>
      <Rich text={l.text} mode={mode} />
      {l.asked > 0 && <Tag lang={lang} n={l.asked} />}{" "}
    </span>
  );
}

function SectionHead({ s, lang, lesson }: { s: NoteSection; lang: Lang; lesson: boolean }) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-baseline gap-3">
        {s.number && <span className="shrink-0 font-[Sora,system-ui,sans-serif] text-sm font-semibold tabular-nums text-brand-600 dark:text-brand-300">{s.number}</span>}
        <h2 className="text-xl font-semibold leading-snug text-brand-950 dark:text-white">{s.title}</h2>
      </div>
      {(s.asked > 0 || lesson) && (
        <div className="flex flex-wrap gap-2">
          {s.asked > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">{tf(lang, "askedSection", { n: s.asked })}</span>
          )}
          {lesson && (
            <Link href={`/ncert/lesson/${s.id}`} className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-800 dark:bg-brand-950 dark:text-brand-200">
              {t(lang, "lessonLink")}
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

const card = "scroll-mt-20 flex flex-col gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.05)] md:p-7 dark:border-zinc-800 dark:bg-zinc-900";

/** Key notes: the exam-relevant lines of each section as bullets. */
export function KeyNotes({ sections, lang, mode, lessons, chapter, figs }: { sections: NoteSection[]; lang: Lang; mode: NcertTextMode; lessons: Set<string>; chapter: string; figs: FigMap }) {
  const withKey = sections.filter((s) => s.key.length > 0 || s.figs.length > 0);
  const skipped = sections.length - withKey.length;
  return (
    <>
      {withKey.map((s) => (
        <section key={s.id} id={`s-${s.id}`} className={card}>
          <SectionHead s={s} lang={lang} lesson={lessons.has(s.id)} />
          <ul className="flex flex-col gap-3">
            {s.key.map((l) => (
              <li key={l.id} className={`flex gap-3 ${body}`}>
                <span aria-hidden className={`mt-[0.7em] h-2 w-2 shrink-0 rounded-full ${l.tier === "gold" ? "bg-amber-500" : "bg-brand-500"}`} />
                <span className={l.tier === "gold" ? "font-medium text-zinc-950 dark:text-white" : ""}>
                  <Rich text={l.text.replace(/^\(?([ivx]{1,4}|[a-h]|\d{1,2})\)\s+/, "")} mode={mode} />
                  {l.asked > 0 && <Tag lang={lang} n={l.asked} />}
                </span>
              </li>
            ))}
          </ul>
          {s.figs.map((f) => figs[f] && <Figure key={f} chapter={chapter} n={f} fig={figs[f]} />)}
        </section>
      ))}
      {skipped > 0 && <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "notesSkipped", { n: skipped })}</p>}
    </>
  );
}

/** Full NCERT text: book paragraphs, lists and "think" questions, cleaned. */
export function FullText({ sections, lang, mode, marks, lessons, chapter, figs }: { sections: NoteSection[]; lang: Lang; mode: NcertTextMode; marks: boolean; lessons: Set<string>; chapter: string; figs: FigMap }) {
  return (
    <>
      {sections.map((s) => (
        <section key={s.id} id={`s-${s.id}`} className={card}>
          <SectionHead s={s} lang={lang} lesson={lessons.has(s.id)} />
          <div className="flex flex-col gap-4">
            {s.blocks.map((b, i) => [
              b.kind === "question" ? (
                <aside key={i} className="flex gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4 dark:border-brand-900 dark:bg-brand-950/40">
                  <span aria-hidden className="font-[Sora,system-ui,sans-serif] text-sm font-semibold text-brand-700 dark:text-brand-300">
                    {t(lang, "notesThink")}
                  </span>
                  <p className="text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {b.lines.map((l) => (
                      <Line key={l.id} l={l} lang={lang} mode={mode} marks={marks} />
                    ))}
                  </p>
                </aside>
              ) : b.kind === "list" ? (
                <ul key={i} className={`flex flex-col gap-2 border-l-2 border-brand-200 pl-4 dark:border-brand-800 ${body}`}>
                  {b.lines.map((l) => (
                    <li key={l.id}>
                      <Line l={l} lang={lang} mode={mode} marks={marks} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p key={i} className={body}>
                  {b.lines.map((l) => (
                    <Line key={l.id} l={l} lang={lang} mode={mode} marks={marks} />
                  ))}
                </p>
              ),
              ...b.lines.flatMap((l) => l.figs ?? []).map((f) => figs[f] && <Figure key={`f${f}`} chapter={chapter} n={f} fig={figs[f]} />),
            ])}
          </div>
        </section>
      ))}
    </>
  );
}

/** Folded contents list with jump links. */
export function Contents({ sections, lang, keyView }: { sections: NoteSection[]; lang: Lang; keyView: boolean }) {
  return (
    <details className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-5 font-semibold">
        {t(lang, "notesContents")}
        <span aria-hidden>⌄</span>
      </summary>
      <ol className="flex flex-col px-3 pb-3">
        {sections
          .filter((s) => !keyView || s.key.length > 0)
          .map((s) => (
            <li key={s.id}>
              <a href={`#s-${s.id}`} className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800">
                <span className="w-10 shrink-0 tabular-nums text-brand-600 dark:text-brand-300">{s.number}</span>
                <span className="flex-1">{s.title}</span>
                {s.asked > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">{s.asked}</span>}
              </a>
            </li>
          ))}
      </ol>
    </details>
  );
}
