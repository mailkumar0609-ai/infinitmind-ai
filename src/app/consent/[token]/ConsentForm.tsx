"use client";

import { useActionState } from "react";
import { decide, type DecideState } from "./actions";
import type { ConsentStatus } from "@/lib/consent";
import { t, type Lang } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls, ErrorText } from "@/app/ui";

export function ConsentForm({ lang, token, initialStatus }: { lang: Lang; token: string; initialStatus: ConsentStatus }) {
  const [state, action, pending] = useActionState<DecideState, FormData>(decide, { status: null, error: null });
  const status = state.status ?? initialStatus;

  if (status === "granted") {
    return (
      <div className="flex flex-col gap-3">
        {state.status === "granted" && <p className="text-sm text-emerald-700 dark:text-emerald-400">{t(lang, "parentDoneGranted")}</p>}
        <form action={action}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="decision" value="withdrawn" />
          <button type="submit" disabled={pending} className={secondaryButtonCls}>
            {t(lang, "parentWithdraw")}
          </button>
        </form>
        <ErrorText lang={lang} error={state.error} />
      </div>
    );
  }
  if (status === "declined") return <p className="text-sm">{t(lang, "parentDoneDeclined")}</p>;
  if (status === "withdrawn") return <p className="text-sm">{t(lang, "parentDoneWithdrawn")}</p>;
  if (status !== "pending") return <p className="text-sm">{t(lang, "parentLinkInvalid")}</p>;

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="declare" className="mt-1" />
        <span>{t(lang, "parentDeclare")}</span>
      </label>
      <ErrorText lang={lang} error={state.error} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="decision" value="granted" disabled={pending} className={buttonCls}>
          {t(lang, "parentAgree")}
        </button>
        <button type="submit" name="decision" value="declined" disabled={pending} className={secondaryButtonCls}>
          {t(lang, "parentDecline")}
        </button>
      </div>
    </form>
  );
}
