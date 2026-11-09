"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SpeechLang } from "@/lib/speech";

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
  const supported = ctor() !== null;

  const stop = useCallback(() => {
    rec.current?.abort();
    rec.current = null;
    setListening(false);
  }, []);

  /** Listens once; `onFinal` gets what was said when the student stops talking. */
  const listen = useCallback(
    (onFinal: (text: string) => void) => {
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
      };
      rec.current = r;
      try {
        r.start();
        setListening(true);
      } catch {
        setError("error");
      }
    },
    [lang],
  );

  useEffect(() => () => rec.current?.abort(), []);
  return { supported, listening, heard, error, listen, stop };
}
