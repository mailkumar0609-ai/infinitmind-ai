"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sentences, speakable, type SpeechLang } from "@/lib/speech";

/**
 * The teacher's voice on the device (free; no AI call). Picks the most natural voice the phone or browser has for the
 * language (Indian English or Hindi first, "natural / neural / Google / online" voices before robotic ones), reads
 * one sentence at a time (a breath between sentences, a slightly lifted question), and says which sentence it is on
 * so the board can follow along.
 */
const GOOD = /natural|neural|google|online|premium|enhanced|siri|wavenet/i;

function pickVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang): SpeechSynthesisVoice | null {
  const want = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "en-GB", "en-US", "en"];
  const score = (v: SpeechSynthesisVoice) => {
    const i = want.findIndex((w) => v.lang.toLowerCase().startsWith(w.toLowerCase()));
    if (i < 0) return -1;
    return (want.length - i) * 10 + (GOOD.test(v.name) ? 5 : 0) + (v.localService ? 0 : 1);
  };
  return voices.filter((v) => score(v) >= 0).sort((a, b) => score(b) - score(a))[0] ?? null;
}

export function useTeacherVoice(lang: SpeechLang) {
  const [on, setOn] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  // each reading has a number; a reading that was cut off (cancel) never calls its onDone
  const reading = useRef(0);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!supported) return;
    const load = () => (voice.current = pickVoice(window.speechSynthesis.getVoices(), lang));
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [lang, supported]);

  const stop = useCallback(() => {
    reading.current++;
    if (supported) window.speechSynthesis.cancel();
    setCurrent(-1);
  }, [supported]);

  /** Reads these display sentences (already split), each turned into what a teacher would say; onDone after the last. */
  const say = useCallback(
    (lines: string[], onDone?: () => void) => {
      if (!supported) return;
      const mine = ++reading.current;
      window.speechSynthesis.cancel();
      lines.forEach((line, i) => {
        const text = speakable(line, lang);
        if (!text) return;
        const u = new SpeechSynthesisUtterance(text);
        if (voice.current) u.voice = voice.current;
        u.lang = voice.current?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
        u.rate = (lang === "hi" ? 0.92 : 0.95) * speed;
        u.pitch = /\?$/.test(line.trim()) ? 1.08 : 1;
        u.onstart = () => {
          if (reading.current === mine) setCurrent(i);
        };
        u.onend = () => {
          if (i !== lines.length - 1 || reading.current !== mine) return;
          setCurrent(-1);
          onDone?.();
        };
        window.speechSynthesis.speak(u);
      });
    },
    [lang, supported, speed],
  );

  useEffect(() => () => stop(), [stop]);
  return { supported, on, setOn, say, stop, current, speed, setSpeed };
}

export { sentences };
