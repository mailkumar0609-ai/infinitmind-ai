import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { t, toLang } from "@/lib/i18n";
import { Loading } from "@/app/ui";
import { Logo } from "@/app/Logo";
import { SignupForm } from "./SignupForm";
import { GoogleSignIn } from "@/app/login/GoogleSignIn";

type SP = Promise<Record<string, string | string[] | undefined>>;

import { FollowUs } from "@/app/FollowUs";

export default function SignupPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Signup searchParams={searchParams} />
    </Suspense>
  );
}

async function Signup({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const lang = toLang(sp.lang);
  if (await getSessionUser()) redirect("/today");
  const other = lang === "hi" ? "en" : "hi";
  return (
    <main className="page-in mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-10 px-6 py-12">
      <Link href="/" aria-label={t(lang, "appName")}>
        <Logo size="xl" stacked />
      </Link>
      <div className="flex w-full flex-col gap-6">
        <h1 className="text-center text-xl font-bold tracking-tight text-brand-950 dark:text-white">{t(lang, "createAccount")}</h1>
        <p className="-mt-3 text-center text-sm text-brand-700 dark:text-brand-300">{t(lang, "signupHint")}</p>
        <GoogleSignIn lang={lang} next="/onboarding" />
        <SignupForm lang={lang} />
      </div>
      <FollowUs />
      <Link href={`/signup?lang=${other}`} className="text-sm text-zinc-500 hover:text-brand-700 dark:hover:text-brand-300">
        {t(lang, "switchLang")}
      </Link>
    </main>
  );
}
