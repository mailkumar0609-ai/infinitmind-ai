"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sentences, speakable, type SpeechLang } from "@/lib/speech";
import { nativeTts } from "@/lib/nativeVoice";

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
  // the browser's voice, or in the Android app (no speechSynthesis in its WebView) the phone's own text-to-speech;
  // decided after the page loads so the server and the phone draw the same first screen
  const [engine, setEngine] = useState<"web" | "native" | null>(null);
  const supported = engine !== null;
  useEffect(() => {
    setEngine(typeof window !== "undefined" && "speechSynthesis" in window ? "web" : nativeTts() ? "native" : null);
  }, []);

  useEffect(() => {
    if (engine !== "web") return;
    const load = () => (voice.current = pickVoice(window.speechSynthesis.getVoices(), lang));
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [lang, engine]);

  const stop = useCallback(() => {
    reading.current++;
    if (engine === "web") window.speechSynthesis.cancel();
    if (engine === "native") nativeTts()?.stop().catch(() => undefined);
    setCurrent(-1);
  }, [engine]);

  /** Reads these display sentences (already split), each turned into what a teacher would say; onDone after the last. */
  const say = useCallback(
    (lines: string[], onDone?: () => void) => {
      if (!engine) return;
      const mine = ++reading.current;
      if (engine === "native") {
        // one sentence at a time; each speak() ends when the sentence has been said
        const tts = nativeTts()!;
        void (async () => {
          await tts.stop().catch(() => undefined);
          for (let i = 0; i < lines.length; i++) {
            if (reading.current !== mine) return;
            const text = speakable(lines[i], lang);
            if (!text) continue;
            setCurrent(i);
            try {
              await tts.speak({ text, lang: lang === "hi" ? "hi-IN" : "en-IN", rate: (lang === "hi" ? 0.92 : 0.95) * speed, pitch: /\?$/.test(lines[i].trim()) ? 1.08 : 1, volume: 1, category: "playback" });
            } catch {
              return; // stopped, or no voice for this language on the phone
            }
          }
          if (reading.current !== mine) return;
          setCurrent(-1);
          onDone?.();
        })();
        return;
      }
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
    [lang, engine, speed],
  );

  useEffect(() => () => stop(), [stop]);
  return { supported, on, setOn, say, stop, current, speed, setSpeed };
}

export { sentences };
