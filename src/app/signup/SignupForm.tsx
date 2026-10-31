"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signup, type SignupState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { inputCls, buttonCls, linkCls, ErrorText } from "@/app/ui";

const initial: SignupState = { error: null, sentTo: null };

export function SignupForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(signup, initial);

  if (state.sentTo) {
    return (
      <div className="flex flex-col gap-3 text-center">
        <p className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "signupSent")}</p>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {t(lang, "signupSentTo")} <strong className="text-zinc-900 dark:text-zinc-100">{state.sentTo}</strong>.{" "}
          {t(lang, "signupSentHelp")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <form action={action} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "emailLabel")}
          <input name="email" type="email" required autoComplete="email" inputMode="email" className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "usernameLabel")}
          <input name="username" required autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "passwordLabel")}
          <input name="password" type="password" required autoComplete="new-password" className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t(lang, "confirmPasswordLabel")}
          <input name="confirm" type="password" required autoComplete="new-password" className={inputCls} />
        </label>
        <ErrorText lang={lang} error={state.error} />
        {state.error === "errAlreadyRegistered" && (
          <Link href={`/login?lang=${lang}`} className={`${linkCls} text-center text-sm`}>
            {t(lang, "alreadyHave")}
          </Link>
        )}
        <button type="submit" disabled={pending} className={`${buttonCls} min-h-11 w-full`}>
          {t(lang, "createAccount")}
        </button>
        <p className="text-center text-xs text-zinc-500">
          {t(lang, "signupAgree")}{" "}
          <Link href="/terms" target="_blank" className="underline">
            {t(lang, "termsLink")}
          </Link>{" "}
          &amp;{" "}
          <Link href="/privacy" target="_blank" className="underline">
            {t(lang, "privacyLink")}
          </Link>
        </p>
      </form>
      <Link href={`/login?lang=${lang}`} className={`${linkCls} text-center text-sm`}>
        {t(lang, "alreadyHave")}
      </Link>
    </div>
  );
}
