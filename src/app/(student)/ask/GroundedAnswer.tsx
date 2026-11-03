"use client";

import Link from "next/link";
import { citationParts } from "@/lib/agents/grounded";
import type { ShownSource } from "@/lib/rag/server";
import type { NcertTextMode } from "@/config/content";
import { ncertExcerpt } from "@/lib/ncertText";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import { linkCls } from "@/app/ui";
import type { AiKind } from "@/config/content";

/** Message for a non-answer status of an AI helper. */
export function AiStatusText({ lang, status }: { lang: Lang; status: string; kind: AiKind }) {
  const key: MsgKey =
    status === "limit" ? "aiLimit" : status === "plan" ? "aiPlanOnly" : status === "off" ? "aiOff" : status === "busy" ? "aiBusy" : status === "invalid" ? "aiInvalid" : status === "consent" ? "aiConsent" : "aiError";
  return (
    <p role="status" className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
      {t(lang, key)}
      {(status === "limit" || status === "plan") && (
        <>
          {" "}
          <Link href="/plans" className={linkCls}>
            {t(lang, "upgradePlan")}
          </Link>
        </>
      )}
    </p>
  );
}

/** An answer whose [n] citations jump to the numbered NCERT sources listed under it. */
export function GroundedAnswer(props: { lang: Lang; text?: string; sources: ShownSource[]; mode: NcertTextMode; idPrefix: string; disclaimer?: boolean }) {
  const { lang, text, sources, mode, idPrefix } = props;
  return (
    <div className="flex flex-col gap-3">
      {text && (
        <p className="whitespace-pre-line leading-relaxed">
          {citationParts(text).map((p, i) =>
            typeof p === "number" ? (
              <a key={i} href={`#${idPrefix}-${p}`} className="mx-0.5 align-super text-xs font-semibold text-brand-700 dark:text-brand-400">
                [{p}]
              </a>
            ) : (
              <span key={i}>{p}</span>
            ),
          )}
        </p>
      )}
      {text && props.disclaimer !== false && <p className="text-xs text-zinc-500">{t(lang, "aiDisclaimer")}</p>}
      {sources.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "askSources")}</p>
          <ol className="flex flex-col gap-2">
            {sources.map((s) => (
              <li key={s.n} id={`${idPrefix}-${s.n}`} className="rounded-md bg-brand-50 p-2 text-sm dark:bg-brand-950/30">
                <p className="text-xs font-medium text-brand-800 dark:text-brand-300">
                  [{s.n}] {s.credit ? `${t(lang, "lessonBeyond")} · ` : ""}
                  {s.chapterName}
                  {s.heading ? ` · ${s.heading}` : ""}
                </p>
                <p className="mt-1 leading-relaxed">{s.credit ? `${s.text.slice(0, 400)}${s.text.length > 400 ? "…" : ""}` : ncertExcerpt(s.text, mode)}</p>
                {s.credit && (
                  <p className="mt-1 text-xs text-zinc-500">
                    {s.credit}
                    {s.url && (
                      <>
                        {" · "}
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className={linkCls}>
                          openstax.org
                        </a>
                      </>
                    )}
                  </p>
                )}
                <Link href={`/ncert/read/${s.chapterId}`} className={`${linkCls} text-xs`}>
                  {t(lang, "openChapter")}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
