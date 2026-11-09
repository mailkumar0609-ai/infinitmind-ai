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

export function useListen(lang: SpeechLang) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  // the browser's recognition, or in the Android app (none in its WebView) the phone's own; decided after load
  const [engine, setEngine] = useState<"web" | "native" | null>(null);
  const supported = engine !== null;
  useEffect(() => {
    // which speech engine the device has is only known in the browser, after the first render
    // In the Android app the phone's own recognition comes first: its WebView does define webkitSpeechRecognition,
    // but it does not work inside an app (the mic opens and nothing is ever heard).
    const n = nativeStt();
    if (n) {
      n.available()
        .then((r) => setEngine(r.available ? "native" : ctor() ? "web" : null))
        .catch(() => setEngine(ctor() ? "web" : null));
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ctor()) setEngine("web");
  }, []);

  const stop = useCallback(() => {
    if (engine === "native") nativeStt()?.stop().catch(() => undefined);
    rec.current?.abort();
    rec.current = null;
    setListening(false);
  }, [engine]);

  /** Listens once; `onFinal` gets what was said when the student stops talking. */
  const listen = useCallback(
    (onFinal: (text: string) => void, onNothing?: () => void) => {
      if (engine === "native") {
        const stt = nativeStt()!;
        setHeard("");
        setError(null);
        void (async () => {
          try {
            let perm = (await stt.checkPermissions()).speechRecognition;
            if (perm !== "granted") perm = (await stt.requestPermissions()).speechRecognition;
            if (perm !== "granted") return setError("not-allowed");
          } catch {
            return setError("not-allowed");
          }
          // Android's recognizer is sometimes still busy right after the teacher's voice: wait a moment, try twice
          for (let attempt = 0; attempt < 2; attempt++) {
            if (attempt) await new Promise((r) => setTimeout(r, 600));
            setListening(true);
            let timer: ReturnType<typeof setTimeout> | undefined;
            try {
              // nothing comes back if the recognizer hangs: give up after 20 s
              const r = await Promise.race([
                stt.start({ language: lang === "hi" ? "hi-IN" : "en-IN", maxResults: 1, partialResults: false, popup: false }),
                new Promise<{ matches?: string[] }>((_, reject) => {
                  timer = setTimeout(() => {
                    stt.stop().catch(() => undefined);
                    reject(new Error("timeout"));
                  }, 20_000);
                }),
              ]);
              clearTimeout(timer);
              const text = ((r && (r as { matches?: string[] }).matches?.[0]) ?? "").trim();
              setHeard(text);
              setListening(false);
              if (text) return onFinal(text);
              setError("no-speech");
              return onNothing?.();
            } catch (e) {
              clearTimeout(timer);
              setListening(false);
              const msg = String((e as Error)?.message ?? e);
              if (/busy|client/i.test(msg) && attempt === 0) continue;
              if (/permission/i.test(msg)) return setError("not-allowed");
              setError(/match|timeout|speech/i.test(msg) ? "no-speech" : `mic: ${msg.slice(0, 60)}`);
              return onNothing?.();
            }
          }
        })();
        return;
      }
      const C = ctor();
      if (!C) return;
      rec.current?.abort();
      const r = new C();
      r.lang = lang === "hi" ? "hi-IN" : "en-IN";
      r.interimResults = true;
      r.maxAlternatives = 1;
      r.continuous = false;
      let final = "";
      setHeard("");
      setError(null);
      r.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
        setHeard(text);
        final = text;
      };
      r.onerror = (e) => setError(e.error ?? "error");
      r.onend = () => {
        setListening(false);
        if (rec.current === r) rec.current = null;
        if (final.trim()) onFinal(final.trim());
        else onNothing?.();
      };
      rec.current = r;
      try {
        r.start();
        setListening(true);
      } catch {
        setError("error");
      }
    },
    [lang, engine],
  );

  /** "Done speaking": ends listening and keeps what was heard. */
  const finish = useCallback(() => {
    if (engine === "native") nativeStt()?.stop().catch(() => undefined);
    else rec.current?.stop();
  }, [engine]);

  useEffect(() => () => rec.current?.abort(), []);
  return { supported, listening, heard, error, listen, stop, finish };
}
