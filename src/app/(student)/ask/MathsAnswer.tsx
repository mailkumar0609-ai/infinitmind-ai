"use client";

import Link from "next/link";
import type { MathsResult } from "@/lib/agents/mathsDoubt";
import type { MathsChapterLink } from "@/lib/rag/server";
import { t, type Lang } from "@/lib/i18n";
import { linkCls } from "@/app/ui";

/** A Mathematics answer (JEE students): shown only when two separate AI solutions agreed; never presented as NCERT text. */
export function MathsAnswer({ lang, result, chapter }: { lang: Lang; result: MathsResult; chapter?: MathsChapterLink | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]">
      {result.kind === "unverified" && <p className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">{t(lang, "mathsUnverified")}</p>}
      {result.kind === "concept" && <p className="whitespace-pre-line leading-relaxed">{result.text}</p>}
      {result.kind === "solved" && (
        <>
          <div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "photoSteps")}</p>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm leading-relaxed">
              {result.steps.map((s, i) => (
                <li key={i} className="whitespace-pre-line">
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <p className="text-sm">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "mathsAnswer")}: </span>
            <strong className="text-base">{result.answer}</strong>
            {result.decimal && <span className="text-zinc-600 dark:text-zinc-400"> ≈ {result.decimal}</span>}
          </p>
        </>
      )}
      {result.kind !== "unverified" && <p className="text-xs text-zinc-500">{t(lang, result.kind === "solved" ? "mathsSolvedNote" : "mathsConceptNote")}</p>}
      {chapter && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{chapter.name}</span>
          <Link href={`/tests/new?chapter=${chapter.id}`} className={linkCls}>
            {t(lang, "planPractice")}
          </Link>
          {chapter.book && (
            <a href={chapter.book} target="_blank" rel="noopener noreferrer" className={linkCls}>
              {t(lang, "jeeReadBook")}
            </a>
          )}
        </p>
      )}
    </div>
  );
}
