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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ctor()) return setEngine("web");
    const n = nativeStt();
    if (n) n.available().then((r) => setEngine(r.available ? "native" : null)).catch(() => undefined);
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
            setListening(true);
            const r = await stt.start({ language: lang === "hi" ? "hi-IN" : "en-IN", maxResults: 1, partialResults: false, popup: false });
            const text = (r && r.matches?.[0]) ?? "";
            setHeard(text);
            setListening(false);
            if (text.trim()) onFinal(text.trim());
            else {
              setError("no-speech");
              onNothing?.();
            }
          } catch {
            setListening(false);
            setError("no-speech");
            onNothing?.();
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
