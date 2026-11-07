"use client";

import { useEffect, useMemo, useState } from "react";
import type { OptionLabel } from "@/lib/types";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { sentences, useTeacherVoice } from "./useTeacherVoice";

const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
type Q = { stem: string; options: Record<OptionLabel, string>; answer: OptionLabel; explanation: string };
export interface ClassData {
  title: string;
  opening: string | null;
  points: { text: string; analogy: string | null; steps: string | null }[];
  example: { problem: string; steps: string[]; answer: string } | null;
  traps: { name: string; fix: string }[];
  check: Q[];
}

/** "Confusing the …" → "confusing the …" after a lead-in; "RNA …" stays as it is. */
const lowerFirst = (x: string) => (/^[A-Z][a-z]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
/** Strips citation marks for the board and the voice ("…stroma [2]" → "…stroma"). */
const plain = (s: string) => s.replace(/\s*\[\d{1,2}\]/g, "").replace(/\*\*/g, "");
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{5,}/g) ?? []);

/**
 * One live class (AI teacher, phase 1): the lesson taught one step at a time on a board, read aloud by the device's
 * own voice (free, Hindi or English), with "explain it differently" on every point (the checked analogy and steps
 * variants), then the worked example, this section's top misunderstandings, and the check one question at a time with
 * instant feedback. A wrong answer re-teaches the point closest to the question. Marked by plain code in the browser.
 */
export function ClassPlayer({ data, lang }: { data: ClassData; lang: Lang }) {
  type Step = { kind: "open" } | { kind: "point"; i: number } | { kind: "example" } | { kind: "traps" } | { kind: "q"; i: number } | { kind: "end" };
  const steps = useMemo<Step[]>(
    () => [
      ...(data.opening ? [{ kind: "open" } as const] : []),
      ...data.points.map((_, i) => ({ kind: "point", i }) as const),
      ...(data.example ? [{ kind: "example" } as const] : []),
      ...(data.traps.length ? [{ kind: "traps" } as const] : []),
      ...data.check.map((_, i) => ({ kind: "q", i }) as const),
      { kind: "end" } as const,
    ],
    [data],
  );
  const [at, setAt] = useState(0);
  const [variant, setVariant] = useState(0); // 0 = the lesson's own words, 1 = analogy, 2 = steps
  const [picked, setPicked] = useState<(OptionLabel | null)[]>(data.check.map(() => null));
  const voice = useTeacherVoice(lang);
  const step = steps[at];

  const pointText = (i: number, v: number) => {
    const p = data.points[i];
    return plain(v === 1 && p.analogy ? p.analogy : v === 2 && p.steps ? p.steps : p.text);
  };
  // the point that a check question is about: most shared content words
  const pointFor = (q: Q) => {
    const qw = words(`${q.stem} ${q.options[q.answer]}`);
    let best = 0;
    let score = -1;
    data.points.forEach((p, i) => {
      const s = [...words(p.text)].filter((w) => qw.has(w)).length;
      if (s > score) [best, score] = [i, s];
    });
    return best;
  };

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
      return [`${link} ${lowerFirst(lines[0] ?? "")}`, ...lines.slice(1)];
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
        ? [say("classSayCorrect"), ...sentences(q.explanation)]
        : [say("classSayWrong", { l: q.answer }), ...sentences(q.explanation), say("classSayAnother"), ...sentences(pointText(re, data.points[re].analogy ? 1 : 2))];
    }
    return [say("lessonScore", { c: data.check.filter((q, i) => picked[i] === q.answer).length, n: data.check.length })];
  })();
  const key = script.join(" ");
  const { on: voiceOn, say: speak } = voice;
  useEffect(() => {
    if (voiceOn) speak(script);
    // re-read only when what is shown changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOn, key]);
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
      <div className="flex items-center justify-between gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden>
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${Math.round((at / (steps.length - 1)) * 100)}%` }} />
        </div>
        {voice.supported && (
          <>
            {voiceOn && (
              <button type="button" className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold dark:border-zinc-700" onClick={() => speak(script)}>
                {t(lang, "classAgain")}
              </button>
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

      <section className="min-h-56 rounded-2xl border border-zinc-200 bg-white p-5 text-lg leading-relaxed shadow-sm dark:border-zinc-800 dark:bg-zinc-900" aria-live="polite">
        {step.kind === "open" && <p>{read(data.opening!)}</p>}
        {step.kind === "point" && (
          <>
            <p className="mb-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
              {tf(lang, "classPoint", { n: step.i + 1, of: data.points.length })}
              {variant === 1 && ` · ${t(lang, "classAnalogy")}`}
              {variant === 2 && ` · ${t(lang, "classSteps")}`}
            </p>
            <p className="whitespace-pre-line">{read(pointText(step.i, variant), variant > 0 ? 1 : 0)}</p>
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
            q={data.check[step.i]}
            n={step.i + 1}
            lang={lang}
            picked={picked[step.i]}
            onPick={(l) => setPicked((p) => p.map((x, k) => (k === step.i ? l : x)))}
            reteach={pointText(pointFor(data.check[step.i]), data.points[pointFor(data.check[step.i])].analogy ? 1 : 2)}
          />
        )}
        {step.kind === "end" && (
          <div className="flex flex-col gap-2">
            <p className="text-2xl font-bold">{tf(lang, "lessonScore", { c: score, n: data.check.length })}</p>
            <p className="text-base">{t(lang, score === data.check.length ? "classEndAll" : "classEndSome")}</p>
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
          <button type="button" className={buttonCls} onClick={next} disabled={step.kind === "q" && picked[step.i] === null}>
            {step.kind === "point" ? t(lang, "classGotIt") : t(lang, "classNext")}
          </button>
        )}
      </div>
    </div>
  );
}

function Question(props: { q: Q; n: number; lang: Lang; picked: OptionLabel | null; onPick: (l: OptionLabel) => void; reteach: string }) {
  const { q, n, lang, picked, onPick, reteach } = props;
  return (
    <div className="flex flex-col gap-2 text-base">
      <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">{tf(lang, "lessonQ", { n })}</p>
      <p className="whitespace-pre-line font-medium">{q.stem}</p>
      {LABELS.map((l) => {
        const state = picked ? (l === q.answer ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40" : picked === l ? "border-red-400 bg-red-50 dark:bg-red-950/40" : "border-transparent") : "border-zinc-200 dark:border-zinc-700";
        return (
          <button key={l} type="button" disabled={!!picked} onClick={() => onPick(l)} className={`rounded-md border px-3 py-2 text-left ${state}`}>
            ({l}) {q.options[l]}
          </button>
        );
      })}
      {picked && (
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-semibold">{picked === q.answer ? `✓ ${t(lang, "classRight")}` : t(lang, "classNotQuite")}</p>
          <p>{q.explanation}</p>
          {picked !== q.answer && (
            <p className="rounded-md bg-brand-50 p-2 dark:bg-brand-950/40">
              <span className="font-semibold">{t(lang, "classAnotherWay")}</span> {reteach}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
