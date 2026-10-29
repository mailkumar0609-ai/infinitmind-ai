import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { buttonCls } from "@/app/ui";
import { LogoMark } from "./Logo";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <p className="flex items-center gap-3 text-base font-bold text-[#0E1440] dark:text-white">
        <LogoMark className="h-8 w-16" />
        InfiniteMind AI
        <span className="text-sm font-medium text-zinc-500">NEET beta</span>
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
  // Signed-in students land on their dashboard; the welcome page is for visitors.
  redirect(profile?.onboarded ? "/today" : "/onboarding");
}
