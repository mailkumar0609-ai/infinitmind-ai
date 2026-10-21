"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { inputCls, buttonCls, linkCls, ErrorText } from "@/app/ui";

const initial: LoginState = { step: "email", email: "", error: null };

export function LoginForm({ lang, next }: { lang: Lang; next: string }) {
  const [state, action, pending] = useActionState(login, initial);

  if (state.step === "email") {
    return (
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="send" />
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "emailLabel")}
          <input name="email" type="email" required autoComplete="email" inputMode="email" defaultValue={state.email} className={inputCls} />
        </label>
        <ErrorText lang={lang} error={state.error} />
        <button type="submit" disabled={pending} className={buttonCls}>
          {t(lang, "sendCode")}
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {t(lang, "codeSentTo")} <strong>{state.email}</strong>
      </p>
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="verify" />
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "codeLabel")}
          <input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            className={`${inputCls} tracking-[0.4em]`}
          />
        </label>
        <ErrorText lang={lang} error={state.error} />
        <button type="submit" disabled={pending} className={buttonCls}>
          {t(lang, "verify")}
        </button>
      </form>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "orClickLink")}</p>
      <form action={action}>
        <input type="hidden" name="intent" value="restart" />
        <button type="submit" className={linkCls}>
          {t(lang, "useDifferentEmail")}
        </button>
      </form>
    </div>
  );
}
