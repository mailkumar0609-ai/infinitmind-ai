"use client";

import { useState } from "react";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { t, type Lang } from "@/lib/i18n";

/** Send the link by WhatsApp or copy it. The app itself sends nothing. */
export function ShareLink({ lang, url, text }: { lang: Lang; url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer" className={buttonCls}>
          {t(lang, "chWhatsapp")}
        </a>
        <button type="button" className={secondaryButtonCls} onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => setCopied(false))}>
          <span role="status">{t(lang, copied ? "chCopied" : "chCopy")}</span>
        </button>
      </div>
      <p className="select-all break-all text-sm text-zinc-600 dark:text-zinc-400">{url}</p>
    </div>
  );
}
