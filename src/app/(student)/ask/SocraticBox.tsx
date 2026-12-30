"use client";

import { useState, useTransition } from "react";
import { socraticAction } from "./actions";
import type { SocraticTurn } from "@/lib/agents/socratic";
import { maxTurnsFor, SOCRATIC_HARD, SOCRATIC_MAX_CHARS } from "@/lib/agents/socratic";
import { citationParts } from "@/lib/agents/grounded";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls } from "@/app/ui";
import { AiStatusText } from "./GroundedAnswer";

export function SocraticBox({ lang, initial = "", embedded = false, jee = false }: { lang: Lang; initial?: string; embedded?: boolean; jee?: boolean }) {
  const [turns, setTurns] = useState<SocraticTurn[]>([]);
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const studentTurns = turns.filter((x) => x.role === "student").length;
  const maxTurns = maxTurnsFor(turns[0]?.text ?? text);

  function send() {
    const msg = text.trim();
    if (msg.length < (turns.length === 0 ? 8 : 1) || pending) return;
    const next: SocraticTurn[] = [...turns, { role: "student", text: msg }];
    setTurns(next);
    setText("");
    setStatus(null);
    start(async () => {
      const res = await socraticAction(JSON.stringify(next));
      if (res.status !== "ok" || !("outcome" in res) || !res.outcome) {
        setStatus(res.status);
        setTurns(turns); // the message was not used up: put the conversation back
        setText(msg);
        return;
      }
      const o = res.outcome;
      if (o.kind === "turn") {
        setTurns([...next, { role: "tutor", text: o.text }]);
        setDone(o.done || studentTurns + 1 >= maxTurns);
      } else {
        if (o.kind === "unverified") {
          setStatus("unverified");
          setTurns(turns);
          setText(msg);
          return;
        }
        setStatus(o.kind === "off_topic" ? (jee ? "jeeOffTopic" : "invalid") : "notfound");
      }
    });
  }

  function reset() {
    setTurns([]);
    setText("");
    setStatus(null);
    setDone(false);
  }

  return (
    <section className={`flex flex-col gap-3 ${embedded ? "" : "border-t border-zinc-200 pt-4 dark:border-zinc-800"}`}>
      {!embedded && <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "socTitle")}</h2>}
      {!embedded && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, jee ? "jeeSocHelp" : "socHelp")}</p>}
      {turns.length > 0 && (
        <ol className="flex flex-col gap-2" aria-live="polite">
          {turns.map((x, i) => (
            <li key={i} className={`rounded-xl p-3 text-sm ${x.role === "tutor" ? "bg-brand-50 dark:bg-brand-950/30" : "border border-zinc-200 dark:border-zinc-800"}`}>
              <p className="mb-1 text-xs font-semibold text-zinc-500">{t(lang, x.role === "tutor" ? "socTutor" : "socYou")}</p>
              <p className="whitespace-pre-line">
                {citationParts(x.text).map((p, k) => (typeof p === "number" ? <sup key={k}>[{p}]</sup> : <span key={k}>{p}</span>))}
              </p>
            </li>
          ))}
        </ol>
      )}
      {status &&
        (status === "notfound" || status === "unverified" || status === "jeeOffTopic" ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, status === "notfound" ? "askNotFound" : status === "jeeOffTopic" ? "jeeSocOffTopic" : "socUnverified")}</p>
        ) : (
          <AiStatusText lang={lang} status={status} kind="tutor" />
        ))}
      {done ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t(lang, "socDone")}</p>
          <button type="button" onClick={reset} className={`${buttonCls} self-start`}>
            {t(lang, "socNew")}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={turns.length === 0 ? SOCRATIC_HARD.questionChars : SOCRATIC_MAX_CHARS}
            rows={turns.length === 0 && text.length > 120 ? 5 : 2}
            placeholder={t(lang, turns.length === 0 ? "socPlaceholder" : "socReply")}
            aria-label={t(lang, "socTitle")}
            className={inputCls}
          />
          {studentTurns === maxTurns - 1 && <p className="text-xs text-zinc-500">{t(lang, "socLastTurn")}</p>}
          <button type="button" onClick={send} disabled={pending} className={`${buttonCls} self-start`}>
            {pending ? t(lang, "socThinking") : t(lang, turns.length === 0 ? "socStart" : "socSend")}
          </button>
        </div>
      )}
    </section>
  );
}
