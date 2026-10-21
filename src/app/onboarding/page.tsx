import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth/dal";
import { t, toLang } from "@/lib/i18n";
import { targetYearOptions } from "@/lib/validation/profile";
import { Shell, Loading } from "@/app/ui";
import { OnboardingForm } from "./OnboardingForm";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function OnboardingPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Onboarding searchParams={searchParams} />
    </Suspense>
  );
}

async function Onboarding({ searchParams }: { searchParams: SP }) {
  await requireUser("/onboarding");
  const profile = await getProfile();
  if (profile?.onboarded) redirect("/profile");
  const lang = toLang((await searchParams).lang);
  return (
    <Shell title={t(lang, "onboardingTitle")} lang={lang} langHref={`/onboarding?lang=${lang === "hi" ? "en" : "hi"}`}>
      <p className="text-zinc-600 dark:text-zinc-400">{t(lang, "onboardingHelp")}</p>
      <OnboardingForm lang={lang} years={targetYearOptions(new Date())} />
    </Shell>
  );
}
