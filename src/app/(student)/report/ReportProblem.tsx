"use client";

import { useState, useTransition } from "react";
import { reportProblemAction, type ReportResult } from "./actions";
import type { ItemKind, ReportReason } from "@/lib/agent/content";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import { inputCls, secondaryButtonCls } from "@/app/ui";

const REASONS: ReportReason[] = ["wrong_answer", "unclear", "typo", "other"];

/** "Report a problem" for one question or card. Two reports from different students take it out automatically. */
export function ReportProblem({ kind, itemId, lang }: { kind: ItemKind; itemId: string; lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("wrong_answer");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ReportResult | null>(null);
  const [pending, start] = useTransition();

  if (result) {
    const key: MsgKey = result === "withdrawn" ? "reportWithdrawn" : result === "sent" ? "reportThanks" : result === "limit" ? "reportLimit" : "reportError";
    return (
      <p role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
        {t(lang, key)}
      </p>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start text-xs text-zinc-500 underline underline-offset-2 hover:text-zinc-800 dark:hover:text-zinc-200">
        {t(lang, "reportProblem")}
      </button>
    );
  }
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-zinc-200 p-2 text-sm dark:border-zinc-800"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setResult(await reportProblemAction(kind, itemId, reason, note)));
      }}
    >
      <fieldset className="flex flex-wrap gap-3">
        <legend className="sr-only">{t(lang, "reportProblem")}</legend>
        {REASONS.map((r) => (
          <label key={r} className="flex items-center gap-1">
            <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
            {t(lang, `reportReason_${r}` as MsgKey)}
          </label>
        ))}
      </fieldset>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={t(lang, "reportNote")} aria-label={t(lang, "reportNote")} className={inputCls} />
      <button type="submit" disabled={pending} className={`${secondaryButtonCls} self-start text-sm`}>
        {t(lang, "reportSend")}
      </button>
    </form>
  );
}
