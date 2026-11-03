"use client";

import { useState } from "react";
import { saveLesson } from "@/lib/offlineAttempt";
import { t, type Lang } from "@/lib/i18n";
import { secondaryButtonCls } from "@/app/ui";

/** "Save for offline": the student chooses to keep this lesson page on this phone (see public/sw.js). */
export function SaveLesson({ chapterId, title, lang }: { chapterId: string; title: string; lang: Lang }) {
  const [state, setState] = useState<"idle" | "saved" | "unavailable">("idle");
  return (
    <div className="flex flex-col gap-1">
      {state !== "saved" && (
        <button type="button" onClick={() => setState(saveLesson(chapterId, title) ? "saved" : "unavailable")} className={`${secondaryButtonCls} self-start`}>
          {t(lang, "lessonSave")}
        </button>
      )}
      {state === "saved" && <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400">{t(lang, "lessonSaved")}</p>}
      {state === "unavailable" && <p role="status" className="text-xs text-amber-700 dark:text-amber-400">{t(lang, "lessonUnavailable")}</p>}
    </div>
  );
}
