"use client";

import { useRef, useState, useTransition } from "react";
import { photoAction } from "./actions";
import type { PhotoView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls } from "@/app/ui";
import { AiStatusText, GroundedAnswer } from "./GroundedAnswer";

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

export function PhotoBox({ lang, mode }: { lang: Lang; mode: NcertTextMode }) {
  const input = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<PhotoView | { status: string } | null>(null);
  const [pending, start] = useTransition();

  function onFile(file: File | undefined) {
    if (!file) return;
    setView(null);
    start(async () => {
      try {
        const data = await shrink(file);
        setView(await photoAction("image/jpeg", data));
      } catch {
        setView({ status: "invalid" });
      }
      if (input.current) input.current.value = "";
    });
  }

  const o = view && "outcome" in view ? (view as PhotoView).outcome : undefined;
  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "photoTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "photoHelp")}</p>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" id="photo-input" onChange={(e) => onFile(e.target.files?.[0])} />
      <button type="button" disabled={pending} onClick={() => input.current?.click()} className={`${buttonCls} self-start`}>
        {pending ? t(lang, "photoSolving") : t(lang, "photoChoose")}
      </button>

      {view && view.status !== "ok" && <AiStatusText lang={lang} status={view.status} kind="tutor" />}

      {o?.kind === "unreadable" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "photoUnreadable")}</p>}
      {o?.kind === "off_topic" && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "photoOffTopic")}</p>}
      {o?.kind === "unverified" && (
        <div role="status" className="flex flex-col gap-1 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoQuestion")}</p>
          <p className="whitespace-pre-line">{o.question}</p>
          <p>{t(lang, "photoUnverified")}</p>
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
            <strong className="text-base tabular-nums">
              {Number(o.answer.toPrecision(6))} {o.unit}
            </strong>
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
