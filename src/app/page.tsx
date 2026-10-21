import { Suspense } from "react";
import Link from "next/link";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { buttonCls, linkCls } from "@/app/ui";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        InfinitMind AI · Biology beta
      </p>
      <h1 className="text-3xl font-semibold leading-tight">
        Study the NCERT sections that matter most, and know exactly what to fix next.
      </h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        High-probability topics from 39 years of NEET papers, NTA-style marking (+4 / −1), and feedback linked to
        NCERT. In English and Hindi.
      </p>
      <Suspense fallback={<div className="h-10" />}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const user = configured ? await getSessionUser() : null;
  if (!user) {
    return (
      <div>
        <Link href="/login" className={`${buttonCls} inline-block`}>
          {t("en", "signIn")} · {t("hi", "signIn")}
        </Link>
      </div>
    );
  }
  const profile = await getProfile();
  const lang = profile?.preferredLanguage ?? "en";
  return (
    <p className="text-sm">
      {t(lang, "homeSignedIn")}: {profile?.displayName ?? user.email} ·{" "}
      <Link href={profile?.onboarded ? "/profile" : "/onboarding"} className={linkCls}>
        {t(lang, "openProfile")}
      </Link>
      {profile?.onboarded && (
        <>
          {" · "}
          <Link href="/today" className={linkCls}>
            {t(lang, "todayLink")}
          </Link>
          {" · "}
          <Link href="/mock" className={linkCls}>
            {t(lang, "mockLink")}
          </Link>
          {" · "}
          <Link href="/tests" className={linkCls}>
            {t(lang, "testsTitle")}
          </Link>
          {" · "}
          <Link href="/plan" className={linkCls}>
            {t(lang, "planLink")}
          </Link>
          {" · "}
          <Link href="/coverage" className={linkCls}>
            {t(lang, "coverageLink")}
          </Link>
        </>
      )}
    </p>
  );
}
