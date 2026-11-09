"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { OptionLabel } from "@/lib/types";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { sentences, useTeacherVoice } from "./useTeacherVoice";
import { finishClassAction, startClassPractice } from "../actions";
import type { NcertTextMode } from "@/config/content";
import { ClassDoubt } from "./ClassDoubt";
import { RaiseHand, type HandResult } from "./RaiseHand";
import { pointOf } from "@/lib/classPlan";
import { useListen } from "./useListen";
import { spokenOption } from "@/lib/voiceInput";

/** Thinking time after the teacher asks a think-first question, before the answer is given (voice class). */
const THINK_MS = 7000;

const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
type Q = { stem: string; options: Record<OptionLabel, string>; answer: OptionLabel; explanation: string };
export interface ClassData {
  title: string;
  opening: string | null;
  points: { text: string; analogy: string | null; steps: string | null; ask?: string | null; memory?: string | null; figure?: { src: string; caption: string; w: number; h: number } | null }[];
  example: { problem: string; steps: string[]; answer: string } | null;
  traps: { name: string; fix: string }[];
  check: Q[];
}

/** "Confusing the …" → "confusing the …" after a lead-in; "RNA …" stays as it is. */
const lowerFirst = (x: string) => (/^[A-Z][a-z]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
/** Strips citation marks for the board and the voice ("…stroma [2]" → "…stroma"). */
const plain = (s: string) => s.replace(/\s*\[\d{1,2}\]/g, "").replace(/\*\*/g, "");

/**
 * One live class (AI teacher, phase 1): the lesson taught one step at a time on a board, read aloud by the device's
 * own voice (free, Hindi or English), with "explain it differently" on every point (the checked analogy and steps
 * variants), then the worked example, this section's top misunderstandings, and the check one question at a time with
 * instant feedback. A wrong answer re-teaches the point closest to the question. Marked by plain code in the browser.
 */
export function ClassPlayer({ data, lang, id, mode, nextLesson, name = null }: { data: ClassData; lang: Lang; id: string; mode: NcertTextMode; nextLesson?: { id: string; title: string; today?: boolean } | null; name?: string | null }) {
  type Step = { kind: "open" } | { kind: "point"; i: number } | { kind: "example" } | { kind: "traps" } | { kind: "q"; i: number } | { kind: "end" };
  const steps = useMemo<Step[]>(
    () => [
      ...(data.opening ? [{ kind: "open" } as const] : []),
      // each check question is asked right after the point it is about (quick questions during class), so the student
      // recalls it while it is fresh and a wrong answer re-teaches that very point
      ...data.points.flatMap((_, i): Step[] => [
        { kind: "point", i },
        ...data.check.flatMap((q, k): Step[] => (pointOf(q, data.points, k, data.check.length) === i ? [{ kind: "q", i: k }] : [])),
      ]),
      ...(data.example ? [{ kind: "example" } as const] : []),
      ...(data.traps.length ? [{ kind: "traps" } as const] : []),
      { kind: "end" } as const,
    ],
    [data],
  );
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState<number | null>(null); // the think-first answer revealed on this point
  const [variant, setVariant] = useState(0); // 0 = the lesson's own words, 1 = analogy, 2 = steps
  const [picked, setPicked] = useState<(OptionLabel | null)[]>(data.check.map(() => null));
  const voice = useTeacherVoice(lang);
  const [saved, setSaved] = useState<boolean | null>(null);
  // the class plays by itself from start to end (founder 2026-11-09); the student can pause and play again
  const [playing, setPlaying] = useState(true);
  const backFromDoubt = useRef(false);
  const [doubtOpen, setDoubtOpen] = useState(false); // the class waits while the student asks a doubt
  const [handActive, setHandActive] = useState(false); // a raised hand: the class waits until the hand comes down
  // remembered on this phone: voice, speed, and where the student stopped in this class
  const store = (k: string, v?: string) => {
    try {
      if (v === undefined) return window.localStorage.getItem(k);
      window.localStorage.setItem(k, v);
    } catch {
      /* private mode: nothing remembered */
    }
    return null;
  };
  useEffect(() => {
    // restoring what this phone remembered once, after load (localStorage is not readable on the server)
    const prefs = store("teach-prefs");
    if (prefs) {
      const p = JSON.parse(prefs) as { on?: boolean; speed?: number };
      if (p.speed) voice.setSpeed(p.speed);
      if (p.on) voice.setOn(true);
    }
    const saved = Number(store(`teach-at-${id}`));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved > 0 && saved < steps.length - 1) setAt(saved);
    // once, on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    store("teach-prefs", JSON.stringify({ on: voice.on, speed: voice.speed }));
  }, [voice.on, voice.speed]);
  useEffect(() => {
    store(`teach-at-${id}`, String(at));
  }, [at, id]);
  // the end of the class: answers saved once (marked again by code on the server) into the student's progress
  useEffect(() => {
    if (steps[at]?.kind !== "end" || saved !== null || picked.some((p) => p === null)) return;
    finishClassAction(id, picked)
      .then((r) => setSaved(r.saved))
      .catch(() => setSaved(false));
  }, [at, steps, saved, picked, id]);
  const step = steps[at];
  // about 2 minutes a point, 1 a quick question, 3 for the example, 1 for mistakes and 1 for the summary
  const minutes = Math.max(10, Math.round(data.points.length * 2 + data.check.length + (data.example ? 3 : 0) + (data.traps.length ? 1 : 0) + 1));
  const stage = t(lang, ({ open: "classStageIntro", point: "classStageTeach", q: "classStageQuick", example: "classStageExample", traps: "classStageTraps", end: "classStageEnd" } as const)[step.kind]);

  // the end-of-class recap: the first sentence of every point
  const recap = data.points.map((p) => sentences(plain(p.text))[0] ?? "").filter(Boolean);
  const pointText = (i: number, v: number) => {
    const p = data.points[i];
    return plain(v === 1 && p.analogy ? p.analogy : v === 2 && p.steps ? p.steps : p.text);
  };
  // a think-first question and its answer (stored as "question || answer"); a translation that lost the separator is ignored
  const askOf = (i: number): [string, string] | null => {
    const parts = (data.points[i].ask ?? "").split("||").map((x) => plain(x.trim()));
    return parts.length === 2 && parts[0] && parts[1] ? [parts[0], parts[1]] : null;
  };
  // the point that a check question is about: most shared content words
  const pointFor = (q: Q) => pointOf(q, data.points, data.check.indexOf(q), data.check.length);

  // What the teacher says for this moment, as display sentences (the board highlights the one being read)
  const say = (k: Parameters<typeof t>[1], v: Record<string, string | number> = {}) => tf(lang, k, v);
  const script: string[] = (() => {
    if (step.kind === "open") return sentences(data.opening!);
    if (step.kind === "point") {
      const lines = sentences(pointText(step.i, variant));
      if (variant > 0) return [say("classSayAnother"), ...lines];
      // a teacher joins the points: "First, …", "Next, …", "And finally, …"
      const last = data.points.length - 1;
      const link = step.i === 0 ? say("classLinkFirst") : step.i === last ? say("classLinkLast") : say((["classLinkNext", "classLinkNow", "classLinkAlso"] as const)[(step.i - 1) % 3]);
      const ask = askOf(step.i);
      // a think-first question is asked and the class waits; the answer and the explanation follow once it is revealed
      if (ask && shown !== step.i) return [`${say("classThinkFirst")}. ${ask[0]}`];
      return [...(ask ? [`${say("classAnswerIs")} ${ask[1]}`] : []), `${link} ${lowerFirst(lines[0] ?? "")}`, ...lines.slice(1)];
    }
    if (step.kind === "example" && data.example)
      return [say("classSayExample"), ...sentences(data.example.problem), ...data.example.steps.map((x, i) => `${say("classStep", { n: i + 1 })} ${x}`), say("classSayAnswer", { a: data.example.answer })];
    if (step.kind === "traps")
      return [
        say("classSayTraps"),
        ...data.traps.flatMap((x, i) => (i === 0 ? [say("classSayCommon", { m: lowerFirst(x.fix) })] : [say("classSayAlsoSlip", { m: lowerFirst(x.name).replace(/[.:]?$/, ".") }), say("classSayRemember", { f: x.fix })])),
      ];
    if (step.kind === "q") {
      const q = data.check[step.i];
      const p = picked[step.i];
      if (!p) return [say("classSayQuestion", { n: step.i + 1 }), ...sentences(q.stem), ...LABELS.map((l) => say("classSayOption", { l, o: q.options[l] }))];
      const re = pointFor(q);
      return p === q.answer
        ? [say((["classSayCorrect", "classSayCorrect2", "classSayCorrect3"] as const)[step.i % 3]), ...sentences(q.explanation)]
        : [say("classSayWrong", { l: q.answer }), ...sentences(q.explanation), say("classSayAnother"), ...sentences(pointText(re, data.points[re].analogy ? 1 : 2))];
    }
    const c = data.check.filter((q, i) => picked[i] === q.answer).length;
    return [say("lessonScore", { c, n: data.check.length }), say(c === data.check.length ? "classEndAll" : "classEndSome"), say("classRecap"), ...recap];
  })();
  const key = script.join(" ");
  const { on: voiceOn, say: speak, stop: stopVoice } = voice;
  const here_i = () => (step.kind === "point" ? step.i : -1);
  useEffect(() => {
    if (doubtOpen || !playing) stopVoice();
  }, [doubtOpen, playing, stopVoice]);
  // Continuous class: after the teacher finishes a step the class moves on by itself, to the end. It waits only for the
  // student's answer to a quick question, a raised hand, an open doubt, or Pause. Without voice, each step stays on the
  // board for about the time it takes to read it.
  const thinking = step.kind === "point" && variant === 0 && !!askOf(step.i) && shown !== step.i;
  const flows = playing && !doubtOpen && !handActive && step.kind !== "end" && (step.kind !== "q" || picked[step.i] !== null);
  useEffect(() => {
    const here = at;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (!playing || doubtOpen || handActive) return;
    const after = thinking
      ? () => {
          // the teacher waits a few seconds for the student to think, then gives the answer
          timer = setTimeout(() => setShown(here_i()), THINK_MS);
        }
      : flows
        ? () => {
            timer = setTimeout(() => {
              setVariant(0);
              setAt((a) => (a === here ? Math.min(a + 1, steps.length - 1) : a));
            }, 900);
          }
        : undefined;
    const back = backFromDoubt.current;
    backFromDoubt.current = false;
    if (voiceOn) speak(back ? [say("classBack"), ...script] : script, after);
    else if (after) timer = setTimeout(after, Math.max(3500, script.join(" ").split(/\s+/).length * 330 + 1500));
    return () => clearTimeout(timer);
    // re-read only when what is shown changes, or the class is paused / held and goes on again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOn, key, handActive, doubtOpen, playing]);
  /** A text on the board, sentence by sentence, the sentence being read highlighted. */
  const read = (text: string, offset = 0) => (
    <>
      {sentences(text).map((x, i) => (
        <span key={i} className={voice.current === offset + i ? "rounded bg-brand-100 dark:bg-brand-900/60" : ""}>
          {x}{" "}
        </span>
      ))}
    </>
  );

  const next = () => {
    setVariant(0);
    setAt((a) => Math.min(a + 1, steps.length - 1));
  };
  const score = data.check.filter((q, i) => picked[i] === q.answer).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
        {stage} · {at + 1}/{steps.length}
      </p>
      <div className="flex items-center justify-between gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden>
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${Math.round((at / (steps.length - 1)) * 100)}%` }} />
        </div>
        {step.kind !== "end" && (
          <button
            type="button"
            className="rounded-md bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700"
            onClick={() => setPlaying((p) => !p)}
            aria-pressed={!playing}
          >
            {playing ? t(lang, "classPause") : t(lang, "classPlay")}
          </button>
        )}
        {voice.supported && (
          <>
            {voiceOn && (
              <>
                <button type="button" className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold dark:border-zinc-700" onClick={() => speak(script)}>
                  {t(lang, "classAgain")}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold tabular-nums dark:border-zinc-700"
                  onClick={() => voice.setSpeed(voice.speed === 1 ? 1.2 : voice.speed === 1.2 ? 0.85 : 1)}
                  aria-label={t(lang, "classSpeed")}
                >
                  {voice.speed}×
                </button>
              </>
            )}
            <button
              type="button"
              className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold dark:border-zinc-700"
              onClick={() => {
                if (voiceOn) voice.stop();
                voice.setOn(!voiceOn);
              }}
              aria-pressed={voiceOn}
            >
              {voiceOn ? t(lang, "classVoiceOff") : t(lang, "classVoiceOn")}
            </button>
          </>
        )}
      </div>

      {!playing && step.kind !== "end" && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {t(lang, "classPausedNote")}
        </p>
      )}
      <section className="min-h-56 rounded-2xl border border-zinc-200 bg-white p-5 text-lg leading-relaxed shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-live="polite">
        {step.kind === "open" && (
          <>
            <p>{read(data.opening!)}</p>
            <div className="mt-4 rounded-xl border border-zinc-200 p-3 text-base dark:border-zinc-700">
              <p className="mb-1 flex justify-between text-sm font-semibold">
                <span>{t(lang, "classAgenda")}</span>
                <span className="font-normal text-zinc-500">{tf(lang, "classMinutes", { m: minutes })}</span>
              </p>
              <ol className="list-decimal pl-5 text-sm">
                <li>{tf(lang, "classAgendaTeach", { n: data.points.length })}</li>
                {data.check.length > 0 && <li>{tf(lang, "classAgendaQuick", { n: data.check.length })}</li>}
                {data.example && <li>{t(lang, "classAgendaExample")}</li>}
                {data.traps.length > 0 && <li>{t(lang, "classAgendaTraps")}</li>}
                <li>{t(lang, "classAgendaSummary")}</li>
              </ol>
            </div>
          </>
        )}
        {step.kind === "point" && (
          <>
            <p className="mb-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
              {tf(lang, "classPoint", { n: step.i + 1, of: data.points.length })}
              {variant === 1 && ` · ${t(lang, "classAnalogy")}`}
              {variant === 2 && ` · ${t(lang, "classSteps")}`}
            </p>
            {variant === 0 && askOf(step.i) && (
              <div className="mb-3 rounded-xl border border-brand-200 bg-brand-50 p-3 text-base dark:border-brand-800 dark:bg-brand-950">
                <p className="mb-1 text-xs font-semibold text-brand-700 dark:text-brand-300">{t(lang, "classThinkFirst")}</p>
                <p>{askOf(step.i)![0]}</p>
                {shown === step.i ? (
                  <p className="mt-2 font-medium">{askOf(step.i)![1]}</p>
                ) : (
                  <>
                    {voiceOn && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "classThinkTime")}</p>}
                    <button type="button" className={`${secondaryButtonCls} mt-2`} onClick={() => setShown(step.i)}>
                      {t(lang, "classShowAnswer")}
                    </button>
                  </>
                )}
              </div>
            )}
            {!thinking && <p className="whitespace-pre-line">{read(pointText(step.i, variant), variant > 0 ? 1 : askOf(step.i) ? 1 : 0)}</p>}
            {!thinking && data.points[step.i].figure && (
              <figure className="mt-3 flex flex-col gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={data.points[step.i].figure!.src} alt={data.points[step.i].figure!.caption} width={data.points[step.i].figure!.w} height={data.points[step.i].figure!.h} loading="lazy" className="h-auto w-full max-w-[560px] rounded-md bg-white" />
                <figcaption className="text-xs text-zinc-500">{data.points[step.i].figure!.caption} · NCERT</figcaption>
              </figure>
            )}
            {!thinking && variant === 0 && data.points[step.i].memory && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-base dark:bg-amber-950">
                <span className="mr-1 text-xs font-semibold">{t(lang, "classMemory")}:</span>
                {plain(data.points[step.i].memory!)}
              </p>
            )}
          </>
        )}
        {step.kind === "example" && data.example && (
          <>
            <p className="mb-2 text-xs font-semibold text-brand-700 dark:text-brand-300">{t(lang, "lessonExample")}</p>
            <p className="whitespace-pre-line">{data.example.problem}</p>
            <ol className="mt-2 list-decimal pl-5 text-base">
              {data.example.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            <p className="mt-2 text-base">
              <strong>{t(lang, "lessonAnswer")}:</strong> {data.example.answer}
            </p>
          </>
        )}
        {step.kind === "traps" && (
          <>
            <p className="mb-2 text-xs font-semibold text-amber-700 dark:text-amber-300">{t(lang, "classTraps")}</p>
            <ul className="flex flex-col gap-3 text-base">
              {data.traps.map((x, i) => (
                <li key={i}>
                  <p className="font-semibold">{x.name}</p>
                  <p>{x.fix}</p>
                </li>
              ))}
            </ul>
          </>
        )}
        {step.kind === "q" && (
          <Question
            key={step.i}
            q={data.check[step.i]}
            n={step.i + 1}
            lang={lang}
            picked={picked[step.i]}
            onPick={(l) => setPicked((p) => p.map((x, k) => (k === step.i ? l : x)))}
            reteach={pointText(pointFor(data.check[step.i]), data.points[pointFor(data.check[step.i])].analogy ? 1 : 2)}
            beforeListen={stopVoice}
          />
        )}
        {step.kind === "end" && (
          <div className="flex flex-col gap-2">
            <p className="text-2xl font-bold">{tf(lang, "lessonScore", { c: score, n: data.check.length })}</p>
            <p className="text-base">{t(lang, score === data.check.length ? "classEndAll" : "classEndSome")}</p>
            <p className="mt-2 text-sm font-semibold">{t(lang, "classRecap")}</p>
            <ul className="list-disc pl-5 text-base">
              {recap.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
            {saved && <p className="text-sm text-emerald-700 dark:text-emerald-400">✓ {t(lang, "classSaved")}</p>}
            {nextLesson && (
              <Link href={`/teach/${nextLesson.id}`} className={`${buttonCls} self-start`}>
                ▶ {tf(lang, nextLesson.today === false ? "classTomorrowNext" : "classNextClass", { t: nextLesson.title })}
              </Link>
            )}
            <Link href="/teach" className={`${secondaryButtonCls} self-start`}>
              {t(lang, "schedBack")}
            </Link>
            <form action={startClassPractice} className="mt-2 flex flex-col gap-1">
              <input type="hidden" name="section" value={id} />
              <button type="submit" className={`${buttonCls} self-start`}>
                {t(lang, "classPractice")}
              </button>
            </form>
            <button
              type="button"
              className={`${secondaryButtonCls} self-start`}
              onClick={() => {
                setPicked(data.check.map(() => null));
                setSaved(null);
                setAt(0);
              }}
            >
              {t(lang, "classRestart")}
            </button>
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        {step.kind === "point" && (
          <button type="button" className={secondaryButtonCls} onClick={() => setVariant((v) => (v + 1) % 3)} disabled={!data.points[step.i].analogy && !data.points[step.i].steps}>
            {t(lang, "classDifferently")}
          </button>
        )}
        {step.kind !== "end" && (
          <ClassDoubt
            lang={lang}
            mode={mode}
            sectionId={id}
            open={doubtOpen}
            setOpen={(v) => {
              setDoubtOpen(v);
              // back to class: the teacher says so and goes on from where the class was (the class effect reads it)
              if (!v) backFromDoubt.current = true;
            }}
            startListening={false}
            onAnswer={(text, byVoice) => {
              // the teacher reads the answer aloud (the first sentences), when voice is on or the doubt was spoken
              if (voice.supported && (voiceOn || byVoice)) speak(sentences(plain(text)).slice(0, 8));
            }}
          />
        )}
        {step.kind !== "end" && !doubtOpen && (
          <RaiseHand
            lang={lang}
            mode={mode}
            sectionId={id}
            name={name}
            voice={{ supported: voice.supported, speed: voice.speed, setSpeed: voice.setSpeed, stop: voice.stop, finishSentence: voice.finishSentence, sayAndWait: voice.sayAndWait }}
            canExplainAgain={step.kind === "point" && !!(data.points[step.i].analogy || data.points[step.i].steps)}
            onStart={() => setHandActive(true)}
            onEnd={(r: HandResult) => {
              if (r === "unclear" && step.kind === "point") {
                // the next way of explaining this point that exists: analogy, then steps, then the lesson's own words
                const p = data.points[step.i];
                setVariant((v) => [1, 2, 0].map((d) => (v + d) % 3).find((x) => x !== v && (x === 0 || (x === 1 ? !!p.analogy : !!p.steps))) ?? v);
              }
              if (r === "next") next();
              setHandActive(false);
            }}
            fallback={() => setDoubtOpen(true)}
          />
        )}
        {step.kind !== "end" && (
          <button type="button" className={buttonCls} onClick={next} disabled={step.kind === "q" && picked[step.i] === null}>
            {step.kind === "point" ? t(lang, "classGotIt") : t(lang, "classNext")}
          </button>
        )}
      </div>
    </div>
  );
}

function Question(props: { q: Q; n: number; lang: Lang; picked: OptionLabel | null; onPick: (l: OptionLabel) => void; reteach: string; beforeListen: () => void }) {
  const { q, n, lang, picked, onPick, reteach, beforeListen } = props;
  // answer by voice: "option B" (the teacher stops talking first so the microphone does not hear her)
  const mic = useListen(lang);
  const [missed, setMissed] = useState(false);
  // one more try after a wrong answer: it does not change the score (the first answer counts), it only helps the student remember
  const [again, setAgain] = useState<"idle" | "trying" | OptionLabel>("idle");
  const trying = again === "trying";
  return (
    <div className="flex flex-col gap-2 text-base">
      <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">{tf(lang, "lessonQ", { n })}</p>
      <p className="whitespace-pre-line font-medium">{q.stem}</p>
      {LABELS.map((l) => {
        const state = picked ? (l === q.answer ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40" : picked === l ? "border-red-400 bg-red-50 dark:bg-red-950/40" : "border-transparent") : "border-zinc-200 dark:border-zinc-700";
        const retryState = trying && l !== picked ? "border-zinc-200 dark:border-zinc-700" : "";
        return (
          <button
            key={l}
            type="button"
            disabled={trying ? l === picked : !!picked}
            onClick={() => (trying ? setAgain(l) : onPick(l))}
            className={`rounded-md border px-3 py-2 text-left ${trying ? retryState || state : state}`}
          >
            ({l}) {q.options[l]}
          </button>
        );
      })}
      {!picked && !trying && mic.supported && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={mic.listening ? buttonCls : secondaryButtonCls}
            aria-pressed={mic.listening}
            onClick={() => {
              // a second tap means "I have said it": keep what was heard (stop() would throw it away)
              if (mic.listening) return mic.finish();
              beforeListen();
              setMissed(false);
              mic.listen(
                (text) => {
                  const l = spokenOption(text);
                  if (l) onPick(l);
                  else setMissed(true);
                },
                () => setMissed(true),
              );
            }}
          >
            🎤 {t(lang, mic.listening ? "handDone" : "classSayAnswer2")}
          </button>
          {mic.listening && <span role="status" className="text-sm">{mic.heard || t(lang, "classListening")}</span>}
          {missed && <span role="alert" className="text-sm text-amber-700 dark:text-amber-300">{t(lang, "classNotCaught")}</span>}
        </div>
      )}
      {picked && (
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-semibold">{picked === q.answer ? `✓ ${t(lang, "classRight")}` : t(lang, "classNotQuite")}</p>
          <p>{q.explanation}</p>
          {picked !== q.answer && (
            <p className="rounded-md bg-brand-50 p-2 dark:bg-brand-950/40">
              <span className="font-semibold">{t(lang, "classAnotherWay")}</span> {reteach}
            </p>
          )}
          {picked !== q.answer && again === "idle" && (
            <button type="button" className={`${secondaryButtonCls} self-start`} onClick={() => setAgain("trying")}>
              {t(lang, "classTryAgain")}
            </button>
          )}
          {picked !== q.answer && again !== "idle" && again !== "trying" && (
            <p className="font-semibold">{again === q.answer ? `✓ ${t(lang, "classRetryRight")}` : t(lang, "classRetryWrong")}</p>
          )}
        </div>
      )}
    </div>
  );
}
