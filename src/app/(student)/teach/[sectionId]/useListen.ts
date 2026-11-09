"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeechLang } from "@/lib/speech";
import { nativeStt } from "@/lib/nativeVoice";

/** The browser's speech recognition (free, on the device; Chrome/Android/Safari). English (India) or Hindi. */
interface Rec {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecCtor = new () => Rec;
const ctor = (): RecCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Timings of one listening turn (ms). */
export const LISTEN = {
  /** nothing heard at all: give up (the class asks once more) */
  noSpeech: 9000,
  /** the student paused this long after speaking: the question is finished */
  silence: 1800,
  /** Android: the final words arrive just after "stopped" */
  grace: 700,
  /** Android's own recognizer: it ends the turn itself, this is only the safety limit */
  nativeWait: 20_000,
  /** never listen longer than this */
  max: 30_000,
  /** right after the teacher's voice the phone's recognizer may still be busy */
  settle: 250,
};

export function useListen(lang: SpeechLang) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState<string | null>(null);
  // what happened during the last listening turn, shown when nothing was heard (so a failure can be told apart)
  const [trace, setTrace] = useState<string[]>([]);
  // after a turn that heard nothing, the phone's own speech dialog (more reliable than the silent recognizer) is used
  const usePopup = useRef(false);
  const rec = useRef<Rec | null>(null);
  // ends the current listening turn now (Done button, or a stop from the class); null when not listening
  const endNow = useRef<((keep: boolean) => void) | null>(null);
  // the browser's recognition, or in the Android app (none in its WebView) the phone's own; decided after load
  const [engine, setEngine] = useState<"web" | "native" | null>(null);
  const supported = engine !== null;
  // the Android app without the speech plugin (an older APK): its WebView "has" web speech that never hears anything
  const [needsUpdate, setNeedsUpdate] = useState(false);
  useEffect(() => {
    // which speech engine the device has is only known in the browser, after the first render
    // In the Android app the phone's own recognition comes first: its WebView does define webkitSpeechRecognition,
    // but it does not work inside an app (the mic opens and nothing is ever heard).
    const n = nativeStt();
    if (n) {
      n.available()
        .then((r) => (r.available ? setEngine("native") : setNeedsUpdate(true)))
        .catch(() => setNeedsUpdate(true));
      return;
    }
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNeedsUpdate(true);
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ctor()) setEngine("web");
  }, []);

  const stop = useCallback(() => {
    endNow.current?.(false);
    if (engine === "native") nativeStt()?.stop().catch(() => undefined);
    rec.current?.abort();
    rec.current = null;
    setListening(false);
  }, [engine]);

  /**
   * Listens for one question, live: the words appear while the student speaks, and the turn ends when they pause
   * (LISTEN.silence), press Done, or say nothing for LISTEN.noSpeech. `onFinal` gets the whole question.
   */
  const listen = useCallback(
    (onFinal: (text: string) => void, onNothing?: () => void) => {
      endNow.current?.(false);
      setHeard("");
      setError(null);
      const t0 = Date.now();
      const note = (what: string) => setTrace((tr) => [...(Date.now() - t0 < 50 ? [] : tr), `${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`].slice(-8));
      note(`start ${engine}`);
      // show "listening" at once on tap, so the button never looks dead while the permission or the engine starts
      setListening(true);
      let last = "";
      let done = false;
      const timers = new Set<ReturnType<typeof setTimeout>>();
      const later = (ms: number, fn: () => void) => {
        const id = setTimeout(() => {
          timers.delete(id);
          fn();
        }, ms);
        timers.add(id);
        return id;
      };
      let silenceTimer: ReturnType<typeof setTimeout> | undefined;
      const cleanups: (() => void)[] = [];
      /** ends this turn once: keep = hand what was heard to the class */
      const finish = (keep: boolean) => {
        if (done) return;
        done = true;
        endNow.current = null;
        timers.forEach(clearTimeout);
        cleanups.forEach((f) => f());
        setListening(false);
        if (!keep) return;
        const text = last.trim();
        note(text ? `heard "${text.slice(0, 30)}"` : "nothing heard");
        usePopup.current = !text;
        if (text) onFinal(text);
        else {
          setError("no-speech");
          onNothing?.();
        }
      };
      endNow.current = finish;
      /** new words heard: show them, and end the turn after a pause */
      const words = (text: string) => {
        if (done || !text.trim()) return;
        last = text;
        setHeard(text);
        if (silenceTimer) clearTimeout(silenceTimer);
        silenceTimer = later(LISTEN.silence, () => {
          stopEngine();
          later(LISTEN.grace, () => finish(true));
        });
      };
      let stopEngine = () => {};
      /** the microphone is open: start the clocks (not while a permission prompt is shown) */
      const begin = (noSpeechMs: number = LISTEN.noSpeech) => {
        setListening(true);
        later(noSpeechMs, () => {
          if (last.trim()) return;
          stopEngine();
          finish(true);
        });
        later(LISTEN.max, () => {
          stopEngine();
          later(LISTEN.grace, () => finish(true));
        });
      };

      if (engine === "native") {
        const stt = nativeStt()!;
        stopEngine = () => void stt.stop().catch(() => undefined);
        void (async () => {
          try {
            // a plugin call that never answers must not hang the turn
            const within = <T,>(ms: number, p: Promise<T>) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
            let perm = (await within(8000, stt.checkPermissions())).speechRecognition;
            if (perm !== "granted") perm = (await stt.requestPermissions()).speechRecognition;
            if (perm !== "granted") {
              setError("not-allowed");
              return finish(false);
            }
          } catch {
            setError("not-allowed");
            return finish(false);
          }
          if (done) return;
          // A recognizer still busy from before: stop it, but never wait for the answer. The plugin's stop() never
          // resolves its promise (speech-recognition 7.0.1 android: stop() has no call.resolve()), so awaiting it hung
          // the turn forever: the button showed "listening" and the microphone was never opened.
          void stt.stop().catch(() => undefined);
          await new Promise((r) => setTimeout(r, LISTEN.settle));
          if (done) return;
          note(usePopup.current ? "mic open (phone dialog)" : "mic open");
          begin(LISTEN.nativeWait);
          try {
            // The phone's own recognizer ends the turn when the student stops talking and returns the whole question.
            // (Live partial results were tried first: in that mode the plugin swallows every recognizer error, so a
            // recognizer that failed showed "listening" forever and nothing else.)
            const r = await stt.start({ language: lang === "hi" ? "hi-IN" : "en-IN", maxResults: 1, partialResults: false, popup: usePopup.current });
            const text = ((r && (r as { matches?: string[] }).matches?.[0]) ?? "").trim();
            if (text) {
              last = text;
              setHeard(text);
            }
            finish(true);
          } catch (e) {
            const msg = String((e as Error)?.message ?? e);
            note(`error: ${msg.slice(0, 40)}`);
            usePopup.current = true;
            if (/permission/i.test(msg)) {
              setError("not-allowed");
              return finish(false);
            }
            if (/match|timeout|speech/i.test(msg)) return finish(true); // nothing heard
            // a real failure of the phone's recognizer: say what it was
            setError(`mic: ${msg.slice(0, 80)}`);
            finish(false);
            onNothing?.();
          }
        })();
        return;
      }

      const C = ctor();
      if (!C) {
        setError("unsupported");
        return finish(false);
      }
      rec.current?.abort();
      const r = new C();
      r.lang = lang === "hi" ? "hi-IN" : "en-IN";
      r.interimResults = true;
      r.maxAlternatives = 1;
      // keep listening through short pauses; this hook ends the turn after LISTEN.silence
      r.continuous = true;
      stopEngine = () => r.stop();
      r.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
        words(text);
      };
      r.onerror = (e) => {
        if (e.error && e.error !== "no-speech" && e.error !== "aborted") setError(e.error);
      };
      r.onend = () => {
        if (rec.current === r) rec.current = null;
        finish(true);
      };
      cleanups.push(() => {
        r.onend = null;
        r.onresult = null;
        if (rec.current === r) {
          rec.current = null;
          r.abort();
        }
      });
      rec.current = r;
      try {
        r.start();
        begin();
      } catch {
        setError("unsupported");
        finish(false);
      }
    },
    [lang, engine],
  );

  /** "Done speaking": ends listening and keeps what was heard. */
  const finish = useCallback(() => {
    const end = endNow.current;
    if (!end) return;
    if (engine === "native") nativeStt()?.stop().catch(() => undefined);
    else rec.current?.stop();
    // the last words may still be on their way
    setTimeout(() => end(true), engine === "native" ? LISTEN.grace : 400);
  }, [engine]);

  useEffect(() => () => endNow.current?.(false), []);
  return { supported, listening, heard, error, engine, needsUpdate, trace, listen, stop, finish };
}
