"use client";

import { useActionState } from "react";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import { inputCls, secondaryButtonCls } from "@/app/ui";
import { talkToCoordinator, type TalkState } from "./coordinatorActions";

/** "Tell your coordinator": school exams, illness, a bad week — it reads the situation and may change the plan. */
export function TalkBox({ lang }: { lang: Lang }) {
  const [state, act, pending] = useActionState<TalkState, FormData>(talkToCoordinator, { status: "idle" });
  return (
    <form action={act} className="flex flex-col gap-2">
      <label htmlFor="co-text" className="text-xs font-medium text-violet-900 dark:text-violet-200">
        {t(lang, "coTalkLabel")}
      </label>
      <div className="flex flex-wrap gap-2">
        <input id="co-text" name="text" minLength={3} maxLength={500} required placeholder={t(lang, "coTalkHint")} className={`${inputCls} min-w-0 flex-1`} />
        <button type="submit" disabled={pending} className={secondaryButtonCls}>
          {pending ? t(lang, "coThinking") : t(lang, "coSend")}
        </button>
      </div>
      {state.status !== "idle" && state.status !== "ok" && <p className="text-xs text-violet-900 dark:text-violet-200">{t(lang, `coSt_${state.status}` as MsgKey)}</p>}
    </form>
  );
}
