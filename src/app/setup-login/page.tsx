import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";
import { SetupLoginForm } from "./CredForms";

export default function SetupLoginPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SetupLogin />
    </Suspense>
  );
}

/** After sign-up (email verified with a code) or for older accounts: choose a username and password once. */
async function SetupLogin() {
  await requireUser("/setup-login");
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (profile.username) redirect("/today");
  const lang = profile.preferredLanguage;
  return (
    <Shell title={t(lang, "setupLoginTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "setupLoginHelp")}</p>
      <SetupLoginForm lang={lang} />
    </Shell>
  );
}
