"use client";

import { useRef, useState, useTransition } from "react";
import { photoReadAction, photoSolveAction } from "./actions";
import type { PhotoView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls } from "@/app/ui";
import { AiStatusText, GroundedAnswer } from "./GroundedAnswer";
import { MathsAnswer } from "./MathsAnswer";
import { SocraticBox } from "./SocraticBox";

const MAX_SIDE = 1280;

/** Shrinks the photo in the browser (about 150–300 KB) so it uploads fast on a weak connection. Returns base64 JPEG. */
async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.8);
  return url.slice(url.indexOf(",") + 1);
}

type ReadState = { question: string; options: string; kind: "numerical" | "theory"; ticket: string };

export function PhotoBox({ lang, mode, jee = false }: { lang: Lang; mode: NcertTextMode; jee?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<PhotoView | { status: string } | null>(null);
  const [read, setRead] = useState<ReadState | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  const [notice, setNotice] = useState<"unreadable" | "off_topic" | null>(null);
  const [reading, startRead] = useTransition();
  const [solving, startSolve] = useTransition();
  const pending = reading || solving;

  // Step 1: read the photo and show what was read, so a misread value can be fixed before solving.
  function onFile(file: File | undefined) {
    if (!file) return;
    setView(null);
    setRead(null);
    setGuide(null);
    setNotice(null);
    startRead(async () => {
      try {
        const data = await shrink(file);
        const r = await photoReadAction("image/jpeg", data);
        if (r.status !== "ok") setView({ status: r.status });
        else if ("reason" in r && r.reason) setNotice(r.reason);
        else if ("transcription" in r && r.transcription) {
          const tr = r.transcription;
          setRead({ question: tr.question, options: tr.options.map((o) => `${o.label}) ${o.text}`).join("\n"), kind: tr.kind, ticket: r.ticket ?? "" });
        }
      } catch {
        setView({ status: "invalid" });
      }
      if (input.current) input.current.value = "";
    });
  }

  // Step 2: solve the checked text.
  function solve() {
    if (!read) return;
    setView(null);
    startSolve(async () => {
      setView(await photoSolveAction(read.ticket, read.question, read.options, read.kind));
    });
  }

  const o = view && "outcome" in view ? (view as PhotoView).outcome : undefined;
  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "photoTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, jee ? "jeePhotoHelp" : "photoHelp")}</p>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" id="photo-input" onChange={(e) => onFile(e.target.files?.[0])} />
      <button type="button" disabled={pending} onClick={() => input.current?.click()} className={`${buttonCls} self-start`}>
        {reading ? t(lang, "photoReadingTitle") : t(lang, "photoChoose")}
      </button>

      {notice === "unreadable" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "photoUnreadable")}</p>}
      {notice === "off_topic" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, jee ? "jeeOffTopic" : "photoOffTopic")}</p>}

      {read && (
        <div className="flex flex-col gap-2 rounded-2xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/30">
          <p className="text-sm font-medium">{t(lang, "photoCheck")}</p>
          <label className="flex flex-col gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            {t(lang, "photoEditQ")}
            <textarea
              value={read.question}
              onChange={(e) => setRead({ ...read, question: e.target.value })}
              rows={Math.min(10, Math.max(3, Math.ceil(read.question.length / 60)))}
              maxLength={2000}
              className={`${inputCls} text-sm font-normal text-zinc-900 dark:text-zinc-100`}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            {t(lang, "photoEditOpts")}
            <textarea
              value={read.options}
              onChange={(e) => setRead({ ...read, options: e.target.value })}
              rows={4}
              maxLength={1200}
              className={`${inputCls} text-sm font-normal text-zinc-900 dark:text-zinc-100`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={solve} disabled={pending} className={buttonCls}>
              {solving ? t(lang, "photoSolving") : t(lang, "photoSolveBtn")}
            </button>
            {/* learn it instead: the checked question goes to the guided tutor (no photo, nothing stored) */}
            <button
              type="button"
              disabled={pending}
              onClick={() => setGuide(`${read.question}${read.options.trim() ? `\n${read.options.trim()}` : ""}`.slice(0, 1500))}
              className="text-sm font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-300"
            >
              {t(lang, "photoGuide")}
            </button>
          </div>
          {guide !== null && <SocraticBox key={guide} lang={lang} initial={guide} embedded jee={jee} />}
        </div>
      )}

      {view && view.status !== "ok" && <AiStatusText lang={lang} status={view.status} kind="tutor" />}

      {o?.kind === "unreadable" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "photoUnreadable")}</p>}
      {o?.kind === "off_topic" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, jee ? "jeeOffTopic" : "photoOffTopic")}</p>}
      {o?.kind === "unverified" && (
        <div role="status" className="flex flex-col gap-1 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
          <p className="whitespace-pre-line">{o.question}</p>
          <p>{t(lang, "photoUnverified")}</p>
          {/* never a dead end: the same checked question goes to the guided tutor */}
          {read && (
            <button
              type="button"
              onClick={() => setGuide(`${read.question}${read.options.trim() ? `\n${read.options.trim()}` : ""}`.slice(0, 1500))}
              className="self-start text-sm font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-300"
            >
              {t(lang, "photoGuide")}
            </button>
          )}
        </div>
      )}
      {o?.kind === "bank" && (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="whitespace-pre-line text-sm">{o.question}</p>
          <p className="text-sm">{t(lang, "photoBank")}</p>
          <p className="text-sm">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoBankAnswer")}: </span>
            <strong>({o.match.answer})</strong>
            {o.match.answerText ? ` ${o.match.answerText}` : ""}
          </p>
        </div>
      )}
      {o?.kind === "numerical" && (
        <div aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
            <p className="whitespace-pre-line text-sm">{o.question}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoSteps")}</p>
            <ol className="list-decimal pl-5 text-sm">
              {o.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
          <p className="text-sm">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoAnswer")}: </span>
            {o.formula ? (
              <strong className="text-base">{o.formula}</strong>
            ) : (
              <strong className="text-base tabular-nums">
                {Number(o.answer.toPrecision(6))} {o.unit}
              </strong>
            )}
            {o.options.length > 0 && (
              <>
                {" · "}
                {o.matchedOption ? (
                  <>
                    {t(lang, "photoOption")}: <strong>({o.matchedOption})</strong>
                  </>
                ) : (
                  t(lang, "photoNoOption")
                )}
              </>
            )}
          </p>
          <p className="text-xs text-zinc-500">{t(lang, "photoCheckNote")}</p>
        </div>
      )}
      {o?.kind === "maths" && (
        <div aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
            <p className="whitespace-pre-line text-sm">{o.question}</p>
          </div>
          <MathsAnswer lang={lang} result={o.result} chapter={(view as PhotoView).chapter} />
        </div>
      )}
      {o?.kind === "judged" && view && (
        <div aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
            <p className="whitespace-pre-line text-sm">{o.question}</p>
          </div>
          <p className="text-sm">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoAnswerNcert")}: </span>
            {o.judged.picked ? (
              <strong>
                ({o.judged.picked}) {o.judged.pickedText}
              </strong>
            ) : (
              t(lang, "photoNoPick")
            )}
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {o.judged.items.map((i) => (
              <li key={i.id}>
                <strong>{t(lang, i.verdict === "true" ? "photoVTrue" : i.verdict === "false" ? "photoVFalse" : "photoVUnknown")}</strong> · {i.text}
                {i.cite.map((n) => (
                  <a key={n} href={`#psrc-${n}`} className="mx-0.5 align-super text-xs font-semibold text-brand-700 dark:text-brand-400">
                    [{n}]
                  </a>
                ))}
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-500">{t(lang, "photoJudgeNote")}</p>
          <GroundedAnswer lang={lang} mode={mode} idPrefix="psrc" sources={(view as PhotoView).sources ?? []} />
        </div>
      )}
      {o?.kind === "theory" && view && "sources" in view && (
        <div aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
            <p className="whitespace-pre-line text-sm">{o.question}</p>
          </div>
          {o.result.outcome.kind === "not_found" && <p className="text-sm">{t(lang, "askNotFound")}</p>}
          <GroundedAnswer lang={lang} mode={mode} idPrefix="psrc" text={o.result.outcome.kind === "answer" ? o.result.outcome.text : undefined} sources={(view as PhotoView).sources ?? []} />
        </div>
      )}
    </section>
  );
}
