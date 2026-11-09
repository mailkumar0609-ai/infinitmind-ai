"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sentences, speakable, type SpeechLang } from "@/lib/speech";
import { nativeTts } from "@/lib/nativeVoice";
import { TEACHER } from "@/config/content";

/**
 * The teacher's voice on the device (free; no AI call). Picks the most natural voice the phone or browser has for the
 * language (Indian English or Hindi first, "natural / neural / Google / online" voices before robotic ones), reads
 * one sentence at a time (a breath between sentences, a slightly lifted question), and says which sentence it is on
 * so the board can follow along.
 */
const GOOD = /natural|neural|google|online|premium|enhanced|siri|wavenet/i;
/**
 * Male voices (TEACHER.voice = "male"): voices named male, and known male voices (Windows/Edge Ravi, Prabhat, Hemant,
 * Madhur; Apple Rishi; Google/Android en-IN "-end-"/"-ene-" and hi-IN "-hid-"/"-hie-": the Android codes are best
 * knowledge, not checked on every phone). Browsers do not report a voice's gender, so this is by name.
 */
const MALE = /\bmale\b|ravi|prabhat|hemant|madhur|rishi|kunal|daniel|david|mark|george|guy|aaron|arthur|thomas|-end-|-ene-|-hid-|-hie-/i;
const FEMALE = /female|heera|neerja|swara|kalpana|veena|lekha|aditi|raveena|zira|samantha|karen|-ahp-|-cxx-|-hia-|-hic-/i;

type VoiceLike = { name: string; lang: string; localService?: boolean; voiceURI?: string };
export function voiceScore(v: VoiceLike, lang: SpeechLang): number {
  const want = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "en-GB", "en-US", "en"];
  const i = want.findIndex((w) => v.lang.toLowerCase().replace("_", "-").startsWith(w.toLowerCase()));
  if (i < 0) return -1;
  const id = `${v.name} ${v.voiceURI ?? ""}`;
  const gender = TEACHER.voice === "male" ? (MALE.test(id) && !/female/i.test(id) ? 8 : FEMALE.test(id) ? -3 : 0) : 0;
  return (want.length - i) * 20 + gender + (GOOD.test(v.name) ? 5 : 0) + (v.localService ? 0 : 1);
}

function pickVoice(voices: SpeechSynthesisVoice[], lang: SpeechLang): SpeechSynthesisVoice | null {
  return voices.filter((v) => voiceScore(v, lang) >= 0).sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang))[0] ?? null;
}

/** Index of the best voice the phone's own speech engine has (Android app), or undefined for its default. */
async function nativeVoiceIndex(lang: SpeechLang): Promise<number | undefined> {
  try {
    const voices = (await nativeTts()?.getSupportedVoices?.())?.voices ?? [];
    let best = -1;
    let top = -1;
    voices.forEach((v, i) => {
      const s = voiceScore(v, lang);
      if (s > top) [top, best] = [s, i];
    });
    return best >= 0 ? best : undefined;
  } catch {
    return undefined;
  }
}

export function useTeacherVoice(lang: SpeechLang) {
  const [on, setOn] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  // each reading has a number; a reading that was cut off (cancel) never calls its onDone
  const reading = useRef(0);
  // a raised hand: stop after the sentence being read, then call this (see finishSentence)
  const after = useRef<(() => void) | null>(null);
  const speaking = useRef(false);
  /** Ends the reading after the current sentence and runs `then` (at once when nothing is being read). */
  const handOver = (mine: number) => {
    if (!after.current || reading.current !== mine) return false;
    const then = after.current;
    after.current = null;
    reading.current++;
    speaking.current = false;
    if (engine === "web") window.speechSynthesis.cancel();
    setCurrent(-1);
    then();
    return true;
  };
  // the browser's voice, or in the Android app (no speechSynthesis in its WebView) the phone's own text-to-speech;
  // decided after the page loads so the server and the phone draw the same first screen
  const [engine, setEngine] = useState<"web" | "native" | null>(null);
  const supported = engine !== null;
  useEffect(() => {
    // which speech engine the device has is only known in the browser, after the first render
    // in the Android app the phone's own voice comes first (more reliable than the WebView's, which may be missing)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEngine(nativeTts() ? "native" : typeof window !== "undefined" && "speechSynthesis" in window ? "web" : null);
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
    speaking.current = false;
    after.current = null;
    if (engine === "web") window.speechSynthesis.cancel();
    if (engine === "native") nativeTts()?.stop().catch(() => undefined);
    setCurrent(-1);
  }, [engine]);

  /** Reads these display sentences (already split), each turned into what a teacher would say; onDone after the last. */
  const say = useCallback(
    (lines: string[], onDone?: () => void) => {
      if (!engine) return;
      const mine = ++reading.current;
      speaking.current = true;
      if (engine === "native") {
        // one sentence at a time; each speak() ends when the sentence has been said
        const tts = nativeTts()!;
        void (async () => {
          await tts.stop().catch(() => undefined);
          const voiceIdx = await nativeVoiceIndex(lang);
          for (let i = 0; i < lines.length; i++) {
            if (reading.current !== mine) return;
            const text = speakable(lines[i], lang);
            if (!text) continue;
            setCurrent(i);
            try {
              await tts.speak({ text, lang: lang === "hi" ? "hi-IN" : "en-IN", rate: (lang === "hi" ? 0.92 : 0.95) * speed, pitch: /\?$/.test(lines[i].trim()) ? 1.08 : 1, volume: 1, category: "playback", ...(voiceIdx !== undefined ? { voice: voiceIdx } : {}) });
            } catch {
              if (reading.current === mine) speaking.current = false;
              return; // stopped, or no voice for this language on the phone
            }
            if (handOver(mine)) return;
          }
          if (reading.current !== mine) return;
          speaking.current = false;
          setCurrent(-1);
          onDone?.();
        })();
        return;
      }
      window.speechSynthesis.cancel();
      // the last sentence that will really be spoken calls onDone (an empty one is skipped)
      const last = lines.map((l) => speakable(l, lang)).findLastIndex((x) => !!x);
      if (last < 0) {
        speaking.current = false;
        onDone?.();
        return;
      }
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
          if (handOver(mine)) return;
          if (i !== last || reading.current !== mine) return;
          speaking.current = false;
          setCurrent(-1);
          onDone?.();
        };
        window.speechSynthesis.speak(u);
      });
    },
    // handOver only reads refs and the engine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, engine, speed],
  );

  /** Like a teacher who sees a raised hand: finish the sentence being read, then `then` (at once if silent). */
  const finishSentence = useCallback((then: () => void) => {
    if (!engine || !speaking.current) return then();
    after.current = then;
    // a browser that never reports the end of a sentence must not keep the student waiting
    const mine = reading.current;
    setTimeout(() => {
      if (after.current === then && reading.current === mine) handOver(mine);
    }, 12_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  /** Says these lines and resolves when they have been said (at once when the phone has no voice). */
  const sayAndWait = useCallback((lines: string[]) => new Promise<void>((done) => (engine ? say(lines, done) : done())), [engine, say]);

  useEffect(() => () => stop(), [stop]);
  return { supported, on, setOn, say, stop, current, speed, setSpeed, finishSentence, sayAndWait };
}

export { sentences };
