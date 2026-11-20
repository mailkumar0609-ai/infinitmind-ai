import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { t, toLang } from "@/lib/i18n";
import { safeNextPath } from "@/lib/validation/profile";
import { Loading } from "@/app/ui";
import { Logo } from "@/app/Logo";
import { LoginForm } from "./LoginForm";
import { GoogleSignIn } from "./GoogleSignIn";

type SP = Promise<Record<string, string | string[] | undefined>>;

import { FollowUs } from "@/app/FollowUs";

export default function LoginPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const lang = toLang(sp.lang);
  const next = safeNextPath(sp.next);
  if (await getSessionUser()) redirect(next);
  const other = lang === "hi" ? "en" : "hi";
  return (
    <main className="page-in mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-10 px-6 py-12">
      <Link href="/" aria-label={t(lang, "appName")}>
        <Logo size="xl" stacked />
      </Link>
      <div className="flex w-full flex-col gap-6">
        <h1 className="text-center text-xl font-bold tracking-tight text-brand-950 dark:text-white">{t(lang, "signIn")}</h1>
        {sp.error === "link" && (
          <p role="alert" className="text-center text-sm text-red-700 dark:text-red-400">
            {t(lang, "errLink")}
          </p>
        )}
        <GoogleSignIn lang={lang} next={next} />
        <LoginForm lang={lang} next={next} />
      </div>
      <FollowUs />
      <Link href={`/login?lang=${other}&next=${encodeURIComponent(next)}`} className="text-sm text-zinc-500 hover:text-brand-700 dark:hover:text-brand-300">
        {t(lang, "switchLang")}
      </Link>
    </main>
  );
}
