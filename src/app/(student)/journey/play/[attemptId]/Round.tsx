"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { QuestionPicture } from "@/app/QuestionPicture";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { t, tf, type Lang } from "@/lib/i18n";
import { NUMERIC_INPUT } from "@/lib/player";
import type { PlayerQuestion } from "@/lib/tests/data";
import type { OptionLabel } from "@/lib/types";
import { answerRound, finishRound, type Feedback } from "../../actions";

/** One question at a time, no clock. The student says how sure they are, and sees at once if it was right and why. */
export function Round({ lang, attemptId, title, questions, done, preview }: { lang: Lang; attemptId: string; title: string; questions: PlayerQuestion[]; done: Record<string, boolean>; preview?: Feedback }) {
  const [results, setResults] = useState(done);
  const [idx, setIdx] = useState(() => {
    const i = questions.findIndex((q) => !(q.id in done));
    return i < 0 ? questions.length - 1 : i;
  });
  const [picked, setPicked] = useState<OptionLabel[]>([]);
  const [typed, setTyped] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(preview ?? null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<Lang>(lang);
  const [busy, start] = useTransition();
  const since = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const q = questions[idx];
  const last = !questions.some((x, i) => i !== idx && !(x.id in results));
  const answered = feedback !== null || q.id in results;
  const ready = q.options.length === 0 ? /\d/.test(typed) : picked.length > 0;

  useEffect(() => {
    since.current = Date.now();
  }, [idx]);
  useEffect(() => {
    if (feedback) panel.current?.focus();
  }, [feedback]);

  const choose = (l: OptionLabel) => setPicked((p) => (q.multi ? (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]) : [l]));
  const send = (sure: boolean | null) =>
    start(async () => {
      setFailed(false);
      const seconds = (Date.now() - since.current) / 1000;
      const f = await answerRound(attemptId, { questionId: q.id, sure, seconds, ...(q.options.length === 0 ? { numeric: typed } : q.multi ? { multi: picked } : { chosen: picked[0] ?? null }) }).catch(() => null);
      if (!f) return setFailed(true);
      setFeedback(f);
      setResults((r) => ({ ...r, [q.id]: f.outcome === "correct" }));
    });
  const next = () => {
    if (last) return start(() => finishRound(attemptId).catch((e) => { if (String((e as { digest?: string })?.digest ?? "").startsWith("NEXT_REDIRECT")) throw e; setFailed(true); }));
    const i = questions.findIndex((x, k) => k !== idx && !(x.id in results));
    setFeedback(null);
    setPicked([]);
    setTyped("");
    setIdx(i);
    top.current?.scrollIntoView({ block: "start" });
  };

  const optionCls = (l: OptionLabel) => {
    if (feedback) {
      if (feedback.right.includes(l)) return "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50";
      if (picked.includes(l)) return "border-red-600 bg-red-50 dark:bg-red-950/50";
      return "border-zinc-300 opacity-70 dark:border-zinc-700";
    }
    return picked.includes(l) ? "border-brand-600 bg-brand-50 dark:bg-brand-950/40" : "border-zinc-300 hover:border-brand-400 dark:border-zinc-700";
  };

  return (
    <main ref={top} className="page-in mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pb-28 pt-5 md:mx-0 md:max-w-3xl md:px-10 md:pb-12 md:pt-10">
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-base font-semibold leading-snug text-brand-950 dark:text-white">{title}</h1>
          {lang === "hi" && !q.pictureOnly && (
            <button type="button" onClick={() => setView(view === "hi" ? "en" : "hi")} aria-label={t(lang, "switchQuestionLang")} className="min-h-9 shrink-0 rounded-md border border-zinc-300 px-2 text-xs font-semibold dark:border-zinc-700">
              {view === "hi" ? "English" : "हिंदी"}
            </button>
          )}
        </div>
        <div className="flex gap-1.5" role="img" aria-label={tf(lang, "joProgress", { n: idx + 1, m: questions.length })}>
          {questions.map((x, i) => (
            <span key={x.id} className={`h-2.5 flex-1 rounded-full ${x.id in results ? (results[x.id] ? "bg-emerald-500" : "bg-red-400") : i === idx ? "bg-brand-600" : "bg-zinc-200 dark:bg-zinc-800"}`} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {!(q.pictureOnly && q.diagramUrl) && <p className="whitespace-pre-line text-base leading-relaxed">{(view === "hi" && q.stemHi) || q.stemEn}</p>}
        {view === "hi" && q.stemHi && q.hiAi && !q.pictureOnly && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "aiTranslated")}</p>}
        {q.diagramUrl && <QuestionPicture src={(view === "hi" && q.diagramUrlHi) || q.diagramUrl} whole={q.pictureOnly} alt={q.pictureOnly ? t(lang, "pictureQuestionAlt") : ""} />}
        {q.multi && <p className="text-sm font-semibold">{t(lang, "multiCorrectNote")}</p>}
      </div>

      {q.options.length === 0 ? (
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "numericAnswerLabel")}
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={20}
            value={typed}
            onChange={(e) => NUMERIC_INPUT.test(e.target.value.trim()) && setTyped(e.target.value.trim())}
            disabled={answered || busy}
            className="min-h-11 w-48 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-lg tabular-nums focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
      ) : (
        <div role="group" aria-label={t(lang, "joOptions")} className={q.pictureOnly ? "grid grid-cols-4 gap-2" : "flex flex-col gap-2"}>
          {q.options.map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={picked.includes(o.label)}
              disabled={answered || busy}
              onClick={() => choose(o.label)}
              className={`flex min-h-12 items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${q.pictureOnly ? "justify-center" : ""} ${optionCls(o.label)}`}
            >
              <span className="font-semibold">{o.label}</span>
              {!q.pictureOnly && <span className="min-w-0 whitespace-pre-line">{(view === "hi" && o.textHi) || o.textEn}</span>}
            </button>
          ))}
        </div>
      )}

      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t(lang, "joFailed")}
        </p>
      )}

      {!answered && (
        <div className="flex flex-col gap-3">
          {ready && <p className="text-sm font-medium">{t(lang, "joHowSure")}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={`${buttonCls} px-3`} disabled={!ready || busy} onClick={() => send(true)}>
              {t(lang, "joSure")}
            </button>
            <button type="button" className={`${secondaryButtonCls} px-3`} disabled={!ready || busy} onClick={() => send(false)}>
              {t(lang, "joUnsure")}
            </button>
          </div>
          <button type="button" className="min-h-11 self-center text-sm text-brand-700 underline underline-offset-2 dark:text-brand-400" disabled={busy} onClick={() => send(null)}>
            {t(lang, "joDontKnow")}
          </button>
        </div>
      )}

      {answered && (
        <div
          ref={panel}
          tabIndex={-1}
          role="status"
          className={`flex flex-col gap-3 rounded-2xl border p-4 text-sm leading-relaxed outline-none ${feedback?.outcome === "correct" ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40" : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"}`}
        >
          {feedback && (
            <>
              <p className="text-base font-bold">{feedback.outcome === "correct" ? t(lang, "joYes") : tf(lang, feedback.outcome === "unattempted" ? "joKeyBlank" : feedback.partial ? "joKeyPart" : "joKeyWrong", { k: feedback.keyText })}</p>
              {feedback.why && (
                <details open={feedback.outcome !== "correct"}>
                  <summary className="cursor-pointer font-semibold">{t(lang, "joWhy")}</summary>
                  <div className="mt-2 max-h-80 overflow-y-auto">{feedback.why}</div>
                </details>
              )}
            </>
          )}
          <button type="button" className={`${buttonCls} self-start`} disabled={busy} onClick={next}>
            {t(lang, last ? "joFinish" : "joNext")}
          </button>
        </div>
      )}
    </main>
  );
}
