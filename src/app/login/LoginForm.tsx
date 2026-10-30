"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { inputCls, buttonCls, linkCls, ErrorText } from "@/app/ui";

const initial: LoginState = { step: "password", email: "", error: null };

export function LoginForm({ lang, next }: { lang: Lang; next: string }) {
  const [state, action, pending] = useActionState(login, initial);

  if (state.step === "password") {
    return (
      <div className="flex w-full flex-col gap-5">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="intent" value="password" />
          <input type="hidden" name="next" value={next} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "loginWho")}
            <input
              name="who"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "passwordLabel")}
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className={inputCls}
            />
          </label>
          <ErrorText lang={lang} error={state.error} />
          <button
            type="submit"
            disabled={pending}
            className={`${buttonCls} min-h-11 w-full`}
          >
            {t(lang, "signIn")}
          </button>
        </form>
        <form action={action} className="text-center">
          <input type="hidden" name="intent" value="useCode" />
          <button type="submit" className={linkCls}>
            {t(lang, "useCodeInstead")}
          </button>
        </form>
        <Link href={`/signup?lang=${lang}&next=${encodeURIComponent(next)}`} className={`${linkCls} block text-center text-sm`}>
          {t(lang, "newHere")}
        </Link>
      </div>
    );
  }

  if (state.step === "email") {
    return (
      <div className="flex w-full flex-col gap-5">
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="intent" value="send" />
          <input type="hidden" name="next" value={next} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "emailLabel")}
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              defaultValue={state.email}
              className={inputCls}
            />
          </label>
          <ErrorText lang={lang} error={state.error} />
          <button
            type="submit"
            disabled={pending}
            className={`${buttonCls} min-h-11 w-full`}
          >
            {t(lang, "sendCode")}
          </button>
        </form>
        <form action={action} className="text-center">
          <input type="hidden" name="intent" value="usePassword" />
          <button type="submit" className={linkCls}>
            {t(lang, "usePasswordInstead")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {t(lang, "codeSentTo")} <strong>{state.email}</strong>
      </p>
      <p className="rounded-md bg-brand-50 p-3 text-sm dark:bg-brand-950/40">
        {t(lang, "orClickLink")}
      </p>
      <details open={state.error !== null} className="text-sm">
        <summary className="cursor-pointer text-zinc-600 dark:text-zinc-400">
          {t(lang, "haveCode")}
        </summary>
        <form action={action} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="intent" value="verify" />
          <input type="hidden" name="next" value={next} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "codeLabel")}
            <input
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              className={`${inputCls} tracking-[0.4em]`}
            />
          </label>
          <ErrorText lang={lang} error={state.error} />
          <button type="submit" disabled={pending} className={`${buttonCls} min-h-11 w-full`}>
            {t(lang, "verify")}
          </button>
        </form>
      </details>
      <form action={action} className="text-center">
        <input type="hidden" name="intent" value="restart" />
        <button type="submit" className={linkCls}>
          {t(lang, "useDifferentEmail")}
        </button>
      </form>
    </div>
  );
}
