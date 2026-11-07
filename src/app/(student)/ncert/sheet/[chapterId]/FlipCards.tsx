"use client";

import { useState } from "react";

/** Quick-recall cards: tap to see the answer, tap again to hide. Printed with answers showing. */
export function FlipCards({ cards, showLabel, hideLabel }: { cards: { key: string; prompt: string; answer: string }[]; showLabel: string; hideLabel: string }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (k: string) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    return n;
  });
  return (
    <ul className="grid gap-2 sm:grid-cols-2 print:grid-cols-2">
      {cards.map((c) => {
        const shown = open.has(c.key);
        return (
          <li key={c.key}>
            <button
              type="button"
              onClick={() => toggle(c.key)}
              aria-expanded={shown}
              className="flex h-full w-full flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-left text-sm transition-colors hover:border-brand-400 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <span className="font-medium leading-snug">{c.prompt}</span>
              <span className={`leading-snug ${shown ? "text-emerald-800 dark:text-emerald-300" : "text-brand-700 dark:text-brand-300 print:hidden"}`}>{shown ? `→ ${c.answer}` : showLabel}</span>
              {!shown && <span className="hidden text-emerald-800 print:block">→ {c.answer}</span>}
              {shown && <span className="text-xs text-zinc-500 print:hidden">{hideLabel}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
