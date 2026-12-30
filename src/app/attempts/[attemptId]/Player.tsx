"use client";

import { SUBJECTS, type SubjectId } from "@/config/neetPattern";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { saveAnswers, submitAttempt } from "@/app/(student)/tests/actions";
import type { PlayerData, PlayerQuestion } from "@/lib/tests/data";
import {
  NUMERIC_INPUT,
  OPTION_LABELS,
  hasAnswer,
  formatClock,
  paletteCounts,
  paletteStatus,
  queueSave,
  secondsLeft,
  sectionsOf,
  type PaletteStatus,
  type PendingSave,
  type PlayerResponse,
} from "@/lib/player";
import { overlayQueue, parseState, queueMap, readRaw, serializeState, writeState, type OfflineState } from "@/lib/offlineAttempt";
import type { OptionLabel } from "@/lib/types";
import { QuestionPicture } from "@/app/QuestionPicture";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";

const PALETTE_CLS: Record<PaletteStatus, string> = {
  "not-visited": "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-600",
  "not-answered": "bg-red-600 text-white border-red-700",
  answered: "bg-emerald-600 text-white border-emerald-700",
  marked: "bg-violet-600 text-white border-violet-700",
  "answered-marked": "bg-violet-600 text-white border-violet-700 ring-2 ring-emerald-400",
};
const PALETTE_LABEL: Record<PaletteStatus, MsgKey> = {
  "not-visited": "palNotVisited",
  "not-answered": "palNotAnswered",
  answered: "palAnswered",
  marked: "palMarked",
  "answered-marked": "palAnsweredMarked",
};

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};
const noStorage = () => () => {};

/**
 * Reads what this device kept for the test (answers not yet uploaded, the clock offset) and starts the player with it.
 * The server render knows nothing about the device, so the player restarts once on the client if something was stored.
 */
const firstRead = new Map<string, string>();
/** What the device held when this page opened. Fixed for the page's life, so saving later never restarts the player. */
function storedAtOpen(attemptId: string): string {
  if (!firstRead.has(attemptId)) firstRead.set(attemptId, readRaw(attemptId));
  return firstRead.get(attemptId)!;
}

export function Player({ data, lang }: { data: PlayerData; lang: Lang }) {
  const id = data.attemptId;
  const raw = useSyncExternalStore(noStorage, () => storedAtOpen(id), () => "");
  useEffect(() => () => void firstRead.delete(id), [id]);
  return <PlayerInner key={raw === "" ? "none" : "stored"} data={data} lang={lang} stored={parseState(raw)} />;
}

function PlayerInner({ data, lang, stored }: { data: PlayerData; lang: Lang; stored: OfflineState }) {
  const { questions, attemptId } = data;
  const ids = useMemo(() => questions.map((q) => q.id), [questions]);
  const sections = useMemo(() => sectionsOf(questions.map((q) => q.subject)), [questions]);
  // Lazy initialisers run once, so reading the clock here is fine.
  // A reload offline would show an old server time, so the offset measured on the first load is kept.
  const [clockOffset] = useState(() => stored.offset ?? Date.parse(data.serverNow) - Date.now());

  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<"question" | "omr">("question");
  // Hindi-medium students can switch the question text to the English original (the Hindi may be an AI translation)
  const [view, setView] = useState<Lang>(lang);
  const [responses, setResponses] = useState<Record<string, PlayerResponse>>(() => overlayQueue(data.responses, stored.queue));
  const [left, setLeft] = useState(() => secondsLeft(data.deadline, Date.now(), clockOffset));
  const [confirm, setConfirm] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "retry">("saved");
  const [closed, setClosed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [, startTransition] = useTransition();

  const queue = useRef(queueMap(stored.queue));
  const inFlight = useRef<Promise<void> | null>(null);
  const visitStart = useRef(0);
  const submitted = useRef(false);
  const submitWanted = useRef(stored.submit);

  /** Keep the not-yet-uploaded answers on this device too. */
  const persist = useCallback(() => {
    writeState(attemptId, serializeState(queue.current.values(), clockOffset, submitWanted.current, Date.now()));
  }, [attemptId, clockOffset]);

  useEffect(() => {
    visitStart.current = Date.now();
  }, []);

  const enqueue = useCallback((s: PendingSave) => {
    queue.current = queueSave(queue.current, s);
    persist();
    setSaveState("saving");
  }, [persist]);

  const sendOnce = useCallback(async () => {
    const batch = [...queue.current.values()];
    try {
      const res = await saveAnswers(attemptId, batch);
      const next = new Map(queue.current);
      for (const s of batch) {
        // Only drop entries nobody changed while this request was in flight.
        if (res.saved.includes(s.questionId) && next.get(s.questionId) === s) next.delete(s.questionId);
      }
      queue.current = next;
      persist();
      if (res.closed) setClosed(true);
      setSaveState(next.size === 0 ? "saved" : res.saved.length ? "saving" : "retry");
    } catch {
      setSaveState("retry");
    }
  }, [attemptId, persist]);

  /** Send queued answers; if a request is already running, wait for it instead of starting another. */
  const flush = useCallback(async () => {
    if (inFlight.current) return inFlight.current;
    if (queue.current.size === 0) return;
    inFlight.current = sendOnce().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [sendOnce]);

  const doSubmit = useCallback(() => {
    if (submitted.current) return;
    submitted.current = true;
    submitWanted.current = true;
    persist();
    startTransition(async () => {
      try {
        if (inFlight.current) await inFlight.current;
        for (let i = 0; i < 3 && queue.current.size > 0 && !closed; i++) await flush();
        // Offline with answers still waiting: do not submit yet, or they would be left out of the marks.
        if (queue.current.size > 0 && !closed && !navigator.onLine) throw new Error("offline");
        await submitAttempt(attemptId);
      } catch {
        // No connection. Everything is kept on this device; the 'online' listener below tries again.
        submitted.current = false;
        setWaiting(true);
      }
    });
  }, [attemptId, closed, flush, persist]);

  // When the connection comes back: upload waiting answers, then finish a submit that was asked for.
  useEffect(() => {
    const back = () => {
      void flush().then(() => {
        if (submitWanted.current && !submitted.current) doSubmit();
      });
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [flush, doSubmit]);

  // Keep a copy on the device from the start (clock offset), and finish a submit left over from before a reload.
  useEffect(() => {
    persist();
    if (submitWanted.current && navigator.onLine) doSubmit();
  }, [persist, doSubmit]);

  // Timer + periodic save
  useEffect(() => {
    const tick = setInterval(() => setLeft(secondsLeft(data.deadline, Date.now(), clockOffset)), 1000);
    const saver = setInterval(() => void flush(), 2000);
    return () => {
      clearInterval(tick);
      clearInterval(saver);
    };
  }, [data.deadline, clockOffset, flush]);

  useEffect(() => {
    if (left === 0 || closed) doSubmit();
  }, [left, closed, doSubmit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (queue.current.size > 0 && !submitted.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const current = questions[idx];

  /** Record the visit to the current question (time spent) and move to another one. */
  const goTo = useCallback(
    (nextIdx: number, change?: Partial<PlayerResponse>) => {
      const q = questions[idx];
      const prev = responses[q.id] ?? { chosen: null, marked: false };
      const updated = { ...prev, ...change };
      const secs = (Date.now() - visitStart.current) / 1000;
      setResponses((r) => ({ ...r, [q.id]: updated }));
      enqueue({ questionId: q.id, chosen: updated.chosen, numeric: updated.numeric ?? null, multi: updated.multi ?? [], marked: updated.marked, addSeconds: mode === "question" ? secs : 0 });
      visitStart.current = Date.now();
      setIdx(Math.max(0, Math.min(questions.length - 1, nextIdx)));
    },
    [enqueue, idx, mode, questions, responses],
  );

  const choose = useCallback(
    (q: PlayerQuestion, label: OptionLabel | null) => {
      const prev = responses[q.id] ?? { chosen: null, marked: false };
      const updated = { ...prev, chosen: label, numeric: null, multi: [] };
      setResponses((r) => ({ ...r, [q.id]: updated }));
      enqueue({ questionId: q.id, chosen: label, numeric: null, multi: [], marked: updated.marked, addSeconds: 0 });
    },
    [enqueue, responses],
  );

  /** Tick or untick one option of a one-or-more-correct question. */
  const toggle = useCallback(
    (q: PlayerQuestion, label: OptionLabel) => {
      const prev = responses[q.id] ?? { chosen: null, marked: false };
      const had = prev.multi ?? [];
      const multi = (had.includes(label) ? had.filter((l) => l !== label) : [...had, label]).sort();
      setResponses((r) => ({ ...r, [q.id]: { ...prev, chosen: null, numeric: null, multi } }));
      enqueue({ questionId: q.id, chosen: null, numeric: null, multi, marked: prev.marked, addSeconds: 0 });
    },
    [enqueue, responses],
  );

  /** Typed answer to a numerical-value question (no options). Only digits, one dot and a leading minus are kept. */
  const typeNumber = useCallback(
    (q: PlayerQuestion, value: string) => {
      if (!NUMERIC_INPUT.test(value)) return;
      const prev = responses[q.id] ?? { chosen: null, marked: false };
      const updated = { ...prev, chosen: null, numeric: value === "" ? null : value };
      setResponses((r) => ({ ...r, [q.id]: updated }));
      enqueue({ questionId: q.id, chosen: null, numeric: updated.numeric, marked: updated.marked, addSeconds: 0 });
    },
    [enqueue, responses],
  );

  const counts = paletteCounts(ids, responses);
  const lowTime = left <= 300;
  const subjectName = (s: string) => (s === "mathematics" || SUBJECTS.includes(s as SubjectId) ? t(lang, s as SubjectId) : s);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 px-3 py-3">
      {waiting && (
        <p role="status" className="rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {t(lang, "submitWaiting")}
        </p>
      )}
      {/* top bar */}
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white/95 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <p className="min-w-0 truncate text-sm font-semibold">{data.title}</p>
        <div className="flex items-center gap-3">
          {lang === "hi" && (
            <button
              type="button"
              className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold dark:border-zinc-700"
              onClick={() => setView(view === "hi" ? "en" : "hi")}
              aria-label={t(lang, "switchQuestionLang")}
            >
              {view === "hi" ? "English" : "हिंदी"}
            </button>
          )}
          <span className={`text-xs ${saveState === "retry" ? "text-red-600" : "text-zinc-500"}`} aria-live="polite">
            {t(lang, saveState === "saved" ? "allSaved" : !online ? "savedOnPhone" : saveState === "saving" ? "saving" : "offlineRetry")}
          </span>
          <span
            className={`rounded-md px-2 py-1 font-mono text-sm font-semibold ${lowTime ? "bg-red-600 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
            aria-label={t(lang, "timeLeft")}
          >
            {formatClock(left)}
          </span>
          <button type="button" className={buttonCls} onClick={() => setConfirm(true)}>
            {t(lang, "submit")}
          </button>
        </div>
      </header>

      {(left === 0 || closed) && (
        <p role="status" className="rounded-md bg-amber-100 p-3 text-sm dark:bg-amber-950">
          {t(lang, "timeUp")}
        </p>
      )}

      {/* section tabs + mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {sections.map((s) => (
            <button
              key={s.subject}
              type="button"
              onClick={() => goTo(s.indexes[0])}
              className={`rounded-md px-3 py-1 text-sm font-medium ${current.subject === s.subject ? "bg-brand-700 text-white" : "bg-zinc-100 dark:bg-zinc-800"}`}
            >
              {subjectName(s.subject)} ({s.indexes.length})
            </button>
          ))}
        </div>
        {/* JEE Main is a computer test with typed answers: no OMR sheet */}
        {!questions.some((q) => q.pictureOnly) && (
          <button type="button" className="text-sm underline" onClick={() => setMode(mode === "question" ? "omr" : "question")}>
            {t(lang, mode === "question" ? "omrMode" : "questionMode")}
          </button>
        )}
      </div>

      {mode === "question" ? (
        <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
          {/* question */}
          <section className="flex flex-col gap-4">
            <p className="text-sm text-zinc-500">
              {t(lang, "questionWord")} {idx + 1} {t(lang, "ofWord")} {questions.length} · {subjectName(current.subject)}
            </p>
            {current.group && (
              <p className="rounded-md bg-sky-50 p-2 text-sm dark:bg-sky-950/40">
                {tf(lang, "sectionBNote", { n: current.group.evaluateFirst, m: current.group.size })}{" "}
                <strong>
                  {tf(lang, "sectionBCount", {
                    a: questions.filter((q) => q.group?.id === current.group!.id && hasAnswer(responses[q.id])).length,
                    n: current.group.evaluateFirst,
                  })}
                </strong>
              </p>
            )}
            <QuestionBody q={current} lang={view} uiLang={lang} />
            {current.marks && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {current.multi && <strong>{t(lang, "multiCorrectNote")} </strong>}
                {tf(lang, "questionMarks", { c: current.marks.correct, w: current.marks.wrong === 0 ? "0" : `−${Math.abs(current.marks.wrong)}` })}
                {current.marks.partial && ` ${t(lang, "partialMarksNote")}`}
              </p>
            )}
            {current.options.length === 0 ? (
              <label className="flex flex-col gap-1 text-sm font-medium">
                {t(lang, "numericAnswerLabel")}
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={20}
                  value={responses[current.id]?.numeric ?? ""}
                  onChange={(e) => typeNumber(current, e.target.value.trim())}
                  disabled={closed}
                  className="min-h-11 w-48 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-lg tabular-nums focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15 dark:border-zinc-700 dark:bg-zinc-900"
                />
                <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{t(lang, "numericAnswerHelp")}</span>
              </label>
            ) : (
            <fieldset className={current.pictureOnly ? "grid min-w-0 grid-cols-4 gap-2" : "flex flex-col gap-2"}>
              <legend className="sr-only">{t(lang, "questionWord")} {idx + 1}</legend>
              {current.options.map((o) => {
                const on = current.multi ? Boolean(responses[current.id]?.multi?.includes(o.label)) : responses[current.id]?.chosen === o.label;
                return (
                  <label
                    key={o.label}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${on ? "border-brand-600 bg-brand-50 dark:bg-brand-950/40" : "border-zinc-300 dark:border-zinc-700"}`}
                  >
                    <input
                      type={current.multi ? "checkbox" : "radio"}
                      name={`q-${current.id}`}
                      className="mt-1"
                      checked={on}
                      onChange={() => (current.multi ? toggle(current, o.label) : choose(current, o.label))}
                      disabled={closed}
                    />
                    <span className="font-semibold">({o.label})</span>
                    <span className="whitespace-pre-line">{(view === "hi" && o.textHi) || o.textEn}</span>
                  </label>
                );
              })}
            </fieldset>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={buttonCls} onClick={() => goTo(idx + 1, { marked: false })} disabled={closed}>
                {t(lang, "saveNext")}
              </button>
              <button
                type="button"
                className={`${secondaryButtonCls} border-violet-500 text-violet-700 dark:text-violet-300`}
                onClick={() => goTo(idx + 1, { marked: true })}
                disabled={closed}
              >
                {t(lang, "markReviewNext")}
              </button>
              <button type="button" className={secondaryButtonCls} onClick={() => choose(current, null)} disabled={closed}>
                {t(lang, "clearResponse")}
              </button>
              <button type="button" className={secondaryButtonCls} onClick={() => goTo(idx - 1)} disabled={idx === 0}>
                {t(lang, "previous")}
              </button>
            </div>
          </section>

          {/* palette */}
          <aside className="flex flex-col gap-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
            <ul className="grid grid-cols-2 gap-1 text-xs">
              {(Object.keys(PALETTE_CLS) as PaletteStatus[]).map((s) => (
                <li key={s} className="flex items-center gap-1">
                  <span className={`inline-block h-4 w-4 rounded border ${PALETTE_CLS[s]}`} />
                  {counts[s]} {t(lang, PALETTE_LABEL[s])}
                </li>
              ))}
            </ul>
            {sections.map((s) => (
              <div key={s.subject}>
                <p className="mb-1 text-xs font-semibold">{subjectName(s.subject)}</p>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 md:grid-cols-6 md:gap-1">
                  {s.indexes.map((i) => {
                    const st = paletteStatus(responses[questions[i].id]);
                    return (
                      <button
                        key={questions[i].id}
                        type="button"
                        onClick={() => goTo(i)}
                        aria-label={`${t(lang, "questionWord")} ${i + 1}: ${t(lang, PALETTE_LABEL[st])}`}
                        className={`h-11 rounded border text-xs font-semibold md:h-8 ${PALETTE_CLS[st]} ${i === idx ? "outline outline-2 outline-offset-1 outline-zinc-900 dark:outline-white" : ""}`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>
        </div>
      ) : (
        <OmrView questions={questions} responses={responses} lang={lang} view={view} closed={closed} onChoose={choose} onType={typeNumber} />
      )}

      {confirm && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col gap-3 overflow-y-auto rounded-lg bg-white p-5 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "submitConfirmTitle")}</h2>
            <ul className="text-sm">
              <li>{t(lang, "palAnswered")}: {counts.answered + counts["answered-marked"]}</li>
              <li>{t(lang, "palMarked")}: {counts.marked}</li>
              <li>{t(lang, "palNotAnswered")}: {counts["not-answered"]}</li>
              <li>{t(lang, "palNotVisited")}: {counts["not-visited"]}</li>
            </ul>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "submitConfirmHelp")}</p>
            <div className="flex gap-2">
              <button type="button" className={buttonCls} onClick={doSubmit}>
                {t(lang, "submitYes")}
              </button>
              <button type="button" className={secondaryButtonCls} onClick={() => setConfirm(false)}>
                {t(lang, "submitNo")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionBody({ q, lang, uiLang }: { q: PlayerQuestion; lang: Lang; uiLang: Lang }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="whitespace-pre-line text-base leading-relaxed">{(lang === "hi" && q.stemHi) || q.stemEn}</p>
      {lang === "hi" && q.stemHi && q.hiAi && !q.pictureOnly && <p className="text-xs text-zinc-500">{t(uiLang, "aiTranslated")}</p>}
      {q.diagramUrl && (
        <QuestionPicture src={(lang === "hi" && q.diagramUrlHi) || q.diagramUrl} whole={q.pictureOnly} alt={q.pictureOnly ? t(uiLang, "pictureQuestionAlt") : ""} />
      )}
    </div>
  );
}

/**
 * Pen-and-paper style, like the real NEET: the question booklet in one scroll and, beside it (above it on phones), a
 * separate OMR answer sheet with a row of bubbles per question. Answers are filled on the sheet only.
 */
function OmrView(props: {
  questions: PlayerQuestion[];
  responses: Record<string, PlayerResponse>;
  lang: Lang;
  view: Lang;
  closed: boolean;
  onChoose: (q: PlayerQuestion, label: OptionLabel | null) => void;
  onType: (q: PlayerQuestion, value: string) => void;
}) {
  const { questions, responses, lang, view, closed, onChoose, onType } = props;
  const sections = useMemo(() => sectionsOf(questions.map((q) => q.subject)), [questions]);
  const subjectName = (s: string) => (s === "mathematics" || SUBJECTS.includes(s as SubjectId) ? t(lang, s as SubjectId) : s);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
      <aside
        aria-label={t(lang, "omrSheet")}
        className="order-first flex flex-col gap-3 rounded-md border border-zinc-300 bg-white p-3 md:sticky md:top-16 md:order-none md:max-h-[calc(100vh-5rem)] md:self-start md:overflow-y-auto dark:border-zinc-700 dark:bg-zinc-900"
      >
        <p className="text-sm font-semibold">{t(lang, "omrSheet")}</p>
        <p className="text-xs text-zinc-500">{t(lang, "omrHelp")}</p>
        {sections.map((sec) => (
          <div key={sec.subject} className="flex flex-col gap-1">
            <p className="text-xs font-semibold">{subjectName(sec.subject)}</p>
            <ol className="flex flex-col gap-1">
              {sec.indexes.map((i) => {
                const q = questions[i];
                const chosen = responses[q.id]?.chosen ?? null;
                if (q.options.length === 0) {
                  return (
                    <li key={q.id} className="flex items-center gap-2">
                      <span className="w-6 text-right text-xs tabular-nums text-zinc-500">{i + 1}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        maxLength={20}
                        aria-label={`${t(lang, "questionWord")} ${i + 1}: ${t(lang, "numericAnswerLabel")}`}
                        value={responses[q.id]?.numeric ?? ""}
                        onChange={(e) => onType(q, e.target.value.trim())}
                        disabled={closed}
                        className="h-8 w-28 rounded-md border-2 border-zinc-400 px-2 text-sm tabular-nums"
                      />
                    </li>
                  );
                }
                return (
                  <li key={q.id} className="flex items-center gap-2" role="radiogroup" aria-label={`${t(lang, "questionWord")} ${i + 1}`}>
                    <span className="w-6 text-right text-xs tabular-nums text-zinc-500">{i + 1}</span>
                    {OPTION_LABELS.map((l) => (
                      <button
                        key={l}
                        type="button"
                        role="radio"
                        aria-checked={chosen === l}
                        aria-label={l}
                        disabled={closed}
                        onClick={() => onChoose(q, chosen === l ? null : l)}
                        className={`h-7 w-7 rounded-full border-2 text-[11px] font-semibold ${chosen === l ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-400 text-zinc-500"}`}
                      >
                        {l}
                      </button>
                    ))}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </aside>
      <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {questions.map((q, i) => (
          <li key={q.id} className="flex flex-col gap-2 py-4">
            <div className="flex gap-2">
              <span className="font-semibold">{i + 1}.</span>
              <QuestionBody q={q} lang={view} uiLang={lang} />
            </div>
            <ul className="ml-6 flex flex-col gap-1 text-sm">
              {!q.pictureOnly && q.options.map((o) => (
                <li key={o.label} className="whitespace-pre-line">
                  ({o.label}) {(view === "hi" && o.textHi) || o.textEn}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
