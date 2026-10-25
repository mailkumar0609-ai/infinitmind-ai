import { ncertTextMode } from "@/config/content";
import { ncertPdfUrl } from "@/lib/ncertText";
import { t, type Lang } from "@/lib/i18n";
import { linkCls } from "@/app/ui";

/** Link to the chapter in the official NCERT textbook; in extract mode, also says that only extracts are shown. */
export function NcertSource({ chapterId, lang }: { chapterId: string; lang: Lang }) {
  const url = ncertPdfUrl(chapterId);
  const extract = ncertTextMode() === "extract";
  if (!url && !extract) return null;
  return (
    <p className="text-xs text-zinc-600 dark:text-zinc-400">
      {extract && <span>{t(lang, "ncertExtractNote")} </span>}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className={linkCls}>
          {t(lang, "ncertSourceLink")}
        </a>
      )}
    </p>
  );
}
