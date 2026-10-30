"use client";

import { useActionState } from "react";
import { changePassword, setCredentials, type CredState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { inputCls, buttonCls, ErrorText } from "@/app/ui";

const empty: CredState = { error: null, done: null };

function PasswordFields({ lang }: { lang: Lang }) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "passwordLabel")}
        <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={inputCls} />
        <span className="text-xs font-normal text-zinc-500">{t(lang, "passwordHelp")}</span>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "confirmPasswordLabel")}
        <input name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={inputCls} />
      </label>
    </>
  );
}

export function SetupLoginForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(setCredentials, empty);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "usernameLabel")}
        <input name="username" required minLength={3} maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputCls} />
        <span className="text-xs font-normal text-zinc-500">{t(lang, "usernameHelp")}</span>
      </label>
      <PasswordFields lang={lang} />
      <ErrorText lang={lang} error={state.error} />
      <button type="submit" disabled={pending} className={`${buttonCls} min-h-11`}>
        {t(lang, "saveLogin")}
      </button>
    </form>
  );
}

export function ChangePasswordForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(changePassword, empty);
  return (
    <form action={action} className="flex flex-col gap-3">
      <PasswordFields lang={lang} />
      <ErrorText lang={lang} error={state.error} />
      {state.done && <p className="text-sm text-emerald-700 dark:text-emerald-400">{t(lang, state.done)}</p>}
      <button type="submit" disabled={pending} className={`${buttonCls} self-start`}>
        {t(lang, "changePasswordTitle")}
      </button>
    </form>
  );
}
