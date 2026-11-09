"use client";

import { useEffect, useRef, useState } from "react";
import type { NcertTextMode } from "@/config/content";
import type { TutorView } from "@/lib/rag/server";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { classifyUtterance } from "@/lib/voiceInput";
import { sentences } from "@/lib/speech";
import { AiStatusText, GroundedAnswer } from "../../ask/GroundedAnswer";
import { classDoubtAction } from "../actions";
import { useListen } from "./useListen";

/** The teacher's voice, as the class gives it to the raised hand. */
export interface HandVoice {
  supported: boolean;
  speed: number;
  setSpeed: (n: number) => void;
  stop: () => void;
  finishSentence: (then: () => void) => void;
  sayAndWait: (lines: string[]) => Promise<void>;
}

/** What the class does when the hand comes down. */
export type HandResult = "resume" | "repeat" | "unclear" | "next" | "silent";

type Phase =
  | { kind: "idle" }
  | { kind: "raised" } // hand up; the teacher finishes his sentence
  | { kind: "listening"; prompt: string }
  | { kind: "checking"; said: string } // looking in NCERT
  | { kind: "answer"; said: string; view: TutorView | null; status?: string }
  | { kind: "confirm" } // "Is your doubt clear now?"
  | { kind: "waiting" } // "wait": the class is paused until the student says go on
  | { kind: "talk"; line: string };

const plain = (s: string) => s.replace(/\s*\[\d{1,2}\]/g, "").replace(/\*\*/g, "");

/**
 * "Raise hand", as in an online class or meeting: the hand goes up, the teacher finishes his sentence, calls on the
 * student and listens. What the student says is understood first by plain code (voiceInput.classifyUtterance):
 * "repeat", "wait", "I didn't understand", "slower", "faster", "next", "nothing" are handled by the class itself, free.
 * Only a real subject doubt is looked up in NCERT (the grounded tutor, one AI call); the teacher reads the answer, asks
 * whether it is clear, and takes the doubt again in other words if not. Without a microphone the typed doubt box is
 * used instead (ClassDoubt).
 */
export function RaiseHand(props: {
  lang: Lang;
  mode: NcertTextMode;
  sectionId: string;
  name: string | null;
  voice: HandVoice;
  canExplainAgain: boolean;
  onStart: () => void;
  onEnd: (r: HandResult) => void;
  fallback: () => void;
}) {
  const { lang, mode, sectionId, name, voice, canExplainAgain, onStart, onEnd, fallback } = props;
  const mic = useListen(lang);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  // each raise of the hand has a number: a cancelled one never acts on late speech or answers
  const turn = useRef(0);
  const doubts = useRef(0);
  const misses = useRef(0);
  const say = (k: Parameters<typeof t>[1], v: Record<string, string | number> = {}) => tf(lang, k, v);

  useEffect(() => () => void turn.current++, []);

  const end = (r: HandResult) => {
    turn.current++;
    mic.stop();
    setPhase({ kind: "idle" });
    onEnd(r);
  };
  /** The teacher says a line (shown on screen too), then the next step runs if this hand is still up. */
  const talk = async (my: number, line: string) => {
    if (turn.current !== my) return false;
    setPhase({ kind: "talk", line });
    await voice.sayAndWait([line]);
    return turn.current === my;
  };
  const listen = (my: number, prompt: string, onSaid: (text: string) => void) => {
    if (turn.current !== my) return;
    setPhase({ kind: "listening", prompt });
    mic.listen(
      (text) => turn.current === my && onSaid(text),
      () => {
        if (turn.current !== my) return;
        // nothing heard: ask once more, then put the hand down
        misses.current++;
        if (misses.current <= 1) void talk(my, say("handNotHeard")).then((ok) => ok && listen(my, say("handNotHeard"), onSaid));
        else void talk(my, say("handNoVoice")).then((ok) => ok && end("resume"));
      },
    );
  };

  /** What the student said after being called on. */
  const handle = async (my: number, said: string) => {
    misses.current = 0;
    const kind = classifyUtterance(said);
    if (kind === "repeat") return (await talk(my, say("handRepeat"))) && end("repeat");
    if (kind === "unclear") return (await talk(my, say(canExplainAgain ? "handUnclear" : "handRepeat"))) && end(canExplainAgain ? "unclear" : "repeat");
    if (kind === "slower" || kind === "faster") {
      voice.setSpeed(kind === "slower" ? (voice.speed > 1 ? 1 : 0.85) : voice.speed < 1 ? 1 : 1.2);
      return (await talk(my, say(kind === "slower" ? "handSlower" : "handFaster"))) && end("repeat");
    }
    if (kind === "wait") {
      if (!(await talk(my, say("handWait")))) return;
      return setPhase({ kind: "waiting" });
    }
    if (kind === "next") return (await talk(my, say("handNext"))) && end("next");
    if (kind === "nothing" || kind === "yes" || kind === "no") return (await talk(my, say("handNothing"))) && end("resume");
    if (kind === "empty") return listen(my, say("handNotHeard"), (x) => void handle(my, x));
    // a real doubt: only now is NCERT searched (one AI call)
    doubts.current++;
    setPhase({ kind: "checking", said });
    void voice.sayAndWait([say("handChecking")]);
    const fd = new FormData();
    fd.set("section", sectionId);
    fd.set("question", said.slice(0, 400));
    // a slow answer: the teacher says he is still on it, so the student is never left in silence
    const slow = setTimeout(() => turn.current === my && void voice.sayAndWait([say("handStillChecking")]), 6000);
    const res = await classDoubtAction(null, fd).catch(() => ({ status: "error" }) as const);
    clearTimeout(slow);
    if (turn.current !== my) return;
    voice.stop();
    const view = res && "outcome" in res ? (res as TutorView) : null;
    setPhase({ kind: "answer", said, view, status: res?.status });
    const out = view?.outcome;
    const lines =
      out?.kind === "answer"
        ? sentences(plain(out.text)).slice(0, 8)
        : out?.kind === "off_topic"
          ? [say("handOffTopic")]
          : out?.kind === "not_found"
            ? [say("handNotFound")]
            : [say("handBusy")];
    await voice.sayAndWait(lines);
    if (turn.current !== my) return;
    if (out?.kind !== "answer") return;
    confirm(my);
  };
  /** "Is your doubt clear now?" — yes: back to class; no: ask again in other words (twice at most). */
  const confirm = (my: number) => {
    void talk(my, say("handClear")).then((ok) => {
      if (!ok) return;
      setPhase({ kind: "confirm" });
      mic.listen(
        (text) => turn.current === my && void onClear(my, text),
        () => turn.current === my && setPhase({ kind: "confirm" }),
      );
    });
  };
  const onClear = async (my: number, text: string) => {
    const k = classifyUtterance(text);
    if (k === "no" || k === "unclear") {
      if (doubts.current >= 2) return (await talk(my, say("handLater"))) && end("resume");
      if (!(await talk(my, say("handAskAgain")))) return;
      return listen(my, say("handAskAgain"), (x) => void handle(my, x));
    }
    if (k === "doubt") return handle(my, text); // a new question straight away
    return (await talk(my, say("handGreat"))) && end("resume");
  };

  /** Hand up: the class stops after the current sentence, then the teacher calls on the student. */
  const raise = () => {
    if (!mic.supported) return fallback();
    const my = ++turn.current;
    doubts.current = 0;
    misses.current = 0;
    onStart();
    setPhase({ kind: "raised" });
    voice.finishSentence(() => {
      if (turn.current !== my) return;
      void talk(my, name ? say("handCallName", { n: name }) : say("handCall")).then((ok) => ok && listen(my, say("handListening"), (x) => void handle(my, x)));
    });
  };
  const lower = () => end("resume");

  if (phase.kind === "idle") {
    return (
      <button type="button" className={secondaryButtonCls} onClick={raise} aria-label={t(lang, "classRaiseHand")}>
        ✋ {t(lang, "classRaiseHand")}
      </button>
    );
  }
  return (
    <section aria-live="polite" aria-label={t(lang, "classRaiseHand")} className="flex w-full flex-col gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 dark:border-amber-500 dark:bg-amber-950/40">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className={`text-2xl ${phase.kind === "raised" ? "animate-bounce" : ""}`}>
            ✋
          </span>
          {phase.kind === "raised" ? t(lang, "handRaised") : t(lang, "handUp")}
        </p>
        <button type="button" className={secondaryButtonCls} onClick={lower}>
          {t(lang, "handLower")}
        </button>
      </div>

      {phase.kind === "raised" && <p className="text-sm">{t(lang, "handWaitTeacher")}</p>}
      {phase.kind === "talk" && <p className="text-base">👨‍🏫 {phase.line}</p>}

      {(phase.kind === "listening" || phase.kind === "confirm") && (
        <div className="flex flex-col gap-2">
          <p className="text-base">👨‍🏫 {phase.kind === "confirm" ? t(lang, "handClear") : phase.prompt}</p>
          <div className="flex items-center gap-3 rounded-xl bg-white p-3 dark:bg-zinc-900">
            <span aria-hidden className={`inline-block h-4 w-4 rounded-full ${mic.listening ? "animate-pulse bg-red-500" : "bg-zinc-300"}`} />
            <span className="text-base">{mic.heard || (mic.listening ? t(lang, "classListening") : "…")}</span>
          </div>
          {mic.error === "not-allowed" || mic.error === "service-not-allowed" ? <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">{t(lang, "classMicDenied")}</p> : null}
          {mic.error?.startsWith("mic:") && <p role="alert" className="text-xs text-amber-800 dark:text-amber-300">{mic.error}</p>}
          <div className="flex flex-wrap gap-2">
            {phase.kind === "listening" && mic.listening && (
              <button type="button" className={buttonCls} onClick={mic.finish}>
                {t(lang, "handDone")}
              </button>
            )}
            {phase.kind === "confirm" && (
              <>
                <button type="button" className={buttonCls} onClick={() => void onClear(turn.current, "yes")}>
                  {t(lang, "handYesClear")}
                </button>
                <button type="button" className={secondaryButtonCls} onClick={() => void onClear(turn.current, "no")}>
                  {t(lang, "handNotClear")}
                </button>
              </>
            )}
            {phase.kind === "listening" && !mic.listening && (
              <button type="button" className={secondaryButtonCls} onClick={() => listen(turn.current, phase.prompt, (x) => void handle(turn.current, x))}>
                🎤 {t(lang, "handSpeakAgain")}
              </button>
            )}
          </div>
        </div>
      )}

      {phase.kind === "checking" && (
        <p className="text-base">
          <span className="font-semibold">{t(lang, "handYouAsked")}</span> “{phase.said}”<br />
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "handChecking")}</span>
        </p>
      )}

      {phase.kind === "answer" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm">
            <span className="font-semibold">{t(lang, "handYouAsked")}</span> “{phase.said}”
          </p>
          {phase.view?.outcome && phase.view.outcome.kind !== "off_topic" ? (
            <GroundedAnswer
              lang={lang}
              mode={mode}
              idPrefix="rh"
              text={phase.view.outcome.kind === "answer" ? phase.view.outcome.text : undefined}
              sources={phase.view.outcome.kind === "answer" ? (phase.view.sources ?? []).filter((s) => (phase.view!.outcome as { cited: number[] }).cited.includes(s.n)) : (phase.view.sources ?? []).slice(0, 3)}
            />
          ) : phase.view?.outcome?.kind === "off_topic" ? (
            <p className="text-sm">{t(lang, "handOffTopic")}</p>
          ) : (
            <AiStatusText lang={lang} status={(phase.status ?? "error") as "error"} kind="tutor" />
          )}
          {phase.view?.outcome?.kind !== "answer" && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={buttonCls} onClick={() => end("resume")}>
                {t(lang, "handBackToClass")}
              </button>
              <button type="button" className={secondaryButtonCls} onClick={() => listen(turn.current, say("handAskAgain"), (x) => void handle(turn.current, x))}>
                🎤 {t(lang, "handSpeakAgain")}
              </button>
            </div>
          )}
        </div>
      )}

      {phase.kind === "waiting" && (
        <div className="flex flex-col gap-2">
          <p className="text-base">👨‍🏫 {t(lang, "handWait")}</p>
          <button type="button" className={`${buttonCls} self-start`} onClick={() => end("repeat")}>
            ▶ {t(lang, "handContinue")}
          </button>
        </div>
      )}
    </section>
  );
}
