"use client";

import { useActionState, useEffect, useRef } from "react";
import type { TutorView } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";
import { AiStatusText, GroundedAnswer } from "../../ask/GroundedAnswer";
import type { Guarded } from "../../ask/actions";
import { classDoubtAction } from "../actions";
import { useListen } from "./useListen";

/** "Ask a doubt" inside the class: the teacher pauses while the box is open; the answer cites NCERT like the Ask page. */
export function ClassDoubt({ lang, mode, sectionId, open, setOpen, onAnswer, startListening }: { lang: Lang; mode: NcertTextMode; sectionId: string; open: boolean; setOpen: (v: boolean) => void; onAnswer: (text: string, byVoice: boolean) => void; startListening: boolean }) {
  const [state, action, pending] = useActionState<Guarded<TutorView> | null, FormData>(classDoubtAction, null);
  const view = state && "outcome" in state ? (state as TutorView) : null;
  const mic = useListen(lang);
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const byVoice = useRef(false);
  // speak the doubt: what is heard goes into the box and is asked at once
  const speakDoubt = () => {
    // a second tap means "I have finished speaking": keep the words and ask (stop() would throw them away)
    if (mic.listening) return mic.finish();
    mic.listen((text) => {
      if (!box.current) return;
      box.current.value = text.slice(0, 400);
      byVoice.current = true;
      if (text.trim().length >= 5) form.current?.requestSubmit();
    });
  };
  // "Raise hand" in the class opens the box already listening
  useEffect(() => {
    if (open && startListening && mic.supported) speakDoubt();
    if (!open) mic.stop();
    // only when the box opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // the answer is read aloud by the teacher (the class passes it to the voice)
  const answerText = view?.outcome?.kind === "answer" ? view.outcome.text : null;
  useEffect(() => {
    if (answerText) onAnswer(answerText, byVoice.current);
    // once per new answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answerText]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, setOpen]);
  if (!open) {
    return (
      <button type="button" className={secondaryButtonCls} onClick={() => setOpen(true)}>
        {t(lang, "classDoubt")}
      </button>
    );
  }
  return (
    <section aria-label={t(lang, "classDoubt")} className="flex w-full flex-col gap-3 rounded-2xl border border-brand-200 bg-white p-4 dark:border-brand-800 dark:bg-zinc-900">
      <p className="text-sm font-semibold">{t(lang, "classDoubtTitle")}</p>
      <form ref={form} action={action} className="flex flex-col gap-2">
        <input type="hidden" name="section" value={sectionId} />
        <textarea ref={box} name="question" required minLength={5} maxLength={400} rows={2} placeholder={t(lang, "askPlaceholder")} aria-label={t(lang, "classDoubt")} className={inputCls} />
        {mic.listening && (
          <p role="status" className="text-sm font-semibold text-brand-700 dark:text-brand-300">
            🎤 {mic.heard ? tf(lang, "classHeard", { h: mic.heard }) : t(lang, "classListening")}
          </p>
        )}
        {mic.error?.startsWith("mic:") && !mic.listening && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{mic.error}</p>}
        {mic.error && !mic.error.startsWith("mic:") && !mic.listening && <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{t(lang, mic.error === "not-allowed" || mic.error === "service-not-allowed" ? "classMicDenied" : mic.error === "unsupported" ? "classNoMic" : "classNotCaught")}</p>}
        {!mic.listening && !mic.heard && mic.error && mic.trace.length > 0 && <p className="text-xs text-zinc-500">{t(lang, "classVoiceCheck")}: {mic.trace.join(" · ")}</p>}
        {!mic.supported && <p className="text-xs text-zinc-500">{t(lang, mic.needsUpdate ? "classMicUpdate" : "classNoMic")}</p>}
        <div className="flex flex-wrap gap-2">
          {mic.supported && (
            <button type="button" onClick={speakDoubt} aria-pressed={mic.listening} className={mic.listening ? buttonCls : secondaryButtonCls}>
              🎤 {t(lang, mic.listening ? "classMicStop" : "classMic")}
            </button>
          )}
          <button type="submit" disabled={pending} className={buttonCls}>
            {pending ? t(lang, "askThinking") : t(lang, "askButton")}
          </button>
          <button type="button" className={secondaryButtonCls} onClick={() => setOpen(false)}>
            {t(lang, "classDoubtBack")}
          </button>
        </div>
      </form>
      {state && state.status !== "ok" && <AiStatusText lang={lang} status={state.status} kind="tutor" />}
      {view?.outcome && (
        <div aria-live="polite" className="flex flex-col gap-3 text-base">
          {view.outcome.kind === "off_topic" && <p className="text-sm">{t(lang, "askOffTopic")}</p>}
          {view.outcome.kind === "not_found" && <p className="text-sm">{t(lang, "askNotFound")}</p>}
          {view.outcome.kind !== "off_topic" && (
            <GroundedAnswer
              lang={lang}
              mode={mode}
              idPrefix="cd"
              text={view.outcome.kind === "answer" ? view.outcome.text : undefined}
              sources={view.outcome.kind === "answer" ? (view.sources ?? []).filter((s) => (view.outcome as { cited: number[] }).cited.includes(s.n)) : (view.sources ?? []).slice(0, 3)}
            />
          )}
        </div>
      )}
    </section>
  );
}
