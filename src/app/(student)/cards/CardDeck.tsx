"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { checkCardAction } from "./actions";
import { ReportProblem } from "@/app/(student)/report/ReportProblem";
import type { CardCheck, DueCard } from "@/lib/lines/server";
import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, inputCls, linkCls } from "@/app/ui";

export function CardDeck({ cards, dueTotal, lang }: { cards: DueCard[]; dueTotal: number; lang: Lang }) {
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<CardCheck | null>(null);
  const [pending, start] = useTransition();

  if (i >= cards.length) {
    return (
      <div className="flex flex-col gap-3">
        <p>{t(lang, "cardsDone")}</p>
        <Link href="/coverage" className={linkCls}>
          {t(lang, "coverageLink")}
        </Link>
      </div>
    );
  }
  const card = cards[i];
  const parts = card.prompt.split("_____");

  const check = () =>
    start(async () => {
      const r = await checkCardAction(card.cardId, answer);
      setResult(r);
    });
  const next = () => {
    setI(i + 1);
    setAnswer("");
    setResult(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-zinc-500">
        {tf(lang, "cardsProgress", { i: i + 1, n: cards.length, d: Math.max(0, dueTotal - i) })}
        {card.tier === "gold" && <span className="ml-2 text-amber-600">★ {t(lang, "tier_gold")}</span>}
      </p>
      <p className="rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5 text-lg leading-relaxed">
        {parts.map((p, k) => (
          <span key={k}>
            {p}
            {k < parts.length - 1 && <span className="mx-1 inline-block min-w-16 border-b-2 border-brand-600 text-center font-semibold">{result ? result.expected : "?"}</span>}
          </span>
        ))}
      </p>
      {!result ? (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (answer.trim()) check();
          }}
        >
          <input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={80}
            autoFocus
            autoComplete="off"
            aria-label={t(lang, "cardsAnswer")}
            placeholder={t(lang, "cardsAnswer")}
            className={`${inputCls} flex-1`}
          />
          <button type="submit" disabled={pending || !answer.trim()} className={buttonCls}>
            {t(lang, "cardsCheck")}
          </button>
        </form>
      ) : (
        <div className="flex flex-col gap-3" role="status">
          <p className={result.correct ? "font-semibold text-emerald-700 dark:text-emerald-400" : "font-semibold text-red-700 dark:text-red-400"}>
            {result.correct ? t(lang, "cardsRight") : tf(lang, "cardsWrong", { a: result.expected })}
          </p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">NCERT: {result.lineText}</p>
          <p className="text-xs text-zinc-500">{tf(lang, result.nextInDays === 1 ? "cardsBackTomorrow" : "cardsBackIn", { d: result.nextInDays })}</p>
          <ReportProblem key={card.cardId} kind="card" itemId={card.cardId} lang={lang} />
          <button type="button" onClick={next} autoFocus className={`${buttonCls} self-start`}>
            {t(lang, "cardsNext")}
          </button>
        </div>
      )}
    </div>
  );
}
