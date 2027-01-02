import Link from "next/link";
import { t, tf, type Lang } from "@/lib/i18n";
import type { ChapterStat } from "@/lib/jee/progress";
import { ncertPdfUrl } from "@/lib/ncertText";
import { JEE_NOTE_IDS } from "@/content/jee";
import { linkCls } from "@/app/ui";

/** Chapters with how often JEE Main asked them, the student's own result, and links to read and practise. */
export function ChapterLinks({ lang, chapters, showSubject = true }: { lang: Lang; chapters: ChapterStat[]; showSubject?: boolean }) {
  return (
    <ul className="flex flex-col gap-3">
      {chapters.map((c) => {
        const book = ncertPdfUrl(c.id);
        return (
          <li key={c.id} className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium">
              {showSubject && <span className="text-zinc-600 dark:text-zinc-400">{t(lang, c.subject)}: </span>}
              {c.name}
            </span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {tf(lang, "jeeAsked", { n: c.available })} ·{" "}
              {c.accuracy === null ? t(lang, "jeeNotTried") : tf(lang, "jeeRight", { p: Math.round(c.accuracy * 100), n: c.seen })}
            </span>
            <span className="flex flex-wrap gap-4">
              <Link href={`/tests/new?chapter=${c.id}`} className={linkCls}>
                {t(lang, "planPractice")}
              </Link>
              {JEE_NOTE_IDS.has(c.id) && (
                <Link href={`/notes/${c.id}`} className={linkCls}>
                  {t(lang, "jnRead")}
                </Link>
              )}
              {book && (
                <a href={book} target="_blank" rel="noopener noreferrer" className={linkCls}>
                  {t(lang, "jeeReadBook")}
                </a>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
