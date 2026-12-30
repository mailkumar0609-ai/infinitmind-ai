/** AI helpers (photo, coach) can take several model calls. */
export const maxDuration = 60;

import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { ncertTextMode } from "@/config/content";
import { t } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { AskForm } from "./AskForm";
import { AgentBox } from "./AgentBox";
import { SocraticBox } from "./SocraticBox";
import { PhotoBox } from "./PhotoBox";

export default function AskPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Ask />
    </Suspense>
  );
}

async function Ask() {
  const { profile } = await requireStudent("/ask");
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  return (
    <Shell nav title={t(lang, "askTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "askHelp")}</p>
      {profile.exam === "jee-main" && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">{t(lang, "jeeAskNote")}</p>
      )}
      {consent.tracking ? (
        <>
          <AskForm lang={lang} mode={ncertTextMode()} />
          <PhotoBox lang={lang} mode={ncertTextMode()} />
          <SocraticBox lang={lang} />
          <section className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "agentTitle")}</h2>
            <AgentBox lang={lang} />
          </section>
        </>
      ) : (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "aiConsent")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      )}
    </Shell>
  );
}
