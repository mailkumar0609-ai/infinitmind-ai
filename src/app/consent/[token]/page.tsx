import { Suspense } from "react";
import { lookupConsent } from "@/lib/auth/consentRequests";
import { t, toLang } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";
import { ConsentForm } from "./ConsentForm";

type Params = Promise<{ token: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ConsentPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Consent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Consent({ params, searchParams }: { params: Params; searchParams: SP }) {
  const { token } = await params;
  const sp = await searchParams;
  let info: Awaited<ReturnType<typeof lookupConsent>>;
  try {
    info = await lookupConsent(token);
  } catch {
    // Database unreachable: say so plainly instead of calling the link invalid.
    const l = toLang(sp.lang);
    return (
      <Shell title={t(l, "parentTitle")} lang={l} langHref={`/consent/${token}?lang=${l === "hi" ? "en" : "hi"}`}>
        <p className="text-sm">{t(l, "tryLater")}</p>
      </Shell>
    );
  }
  const lang = sp.lang ? toLang(sp.lang) : (info?.lang ?? "en");
  const langHref = `/consent/${token}?lang=${lang === "hi" ? "en" : "hi"}`;

  if (!info || info.expired || info.status === "superseded") {
    return (
      <Shell title={t(lang, "parentTitle")} lang={lang} langHref={langHref}>
        <p className="text-sm">{t(lang, "parentLinkInvalid")}</p>
      </Shell>
    );
  }
  const name = info.studentName ?? (lang === "hi" ? "एक विद्यार्थी" : "A student");
  return (
    <Shell title={t(lang, "parentTitle")} lang={lang} langHref={langHref}>
      <p>
        <strong>{name}</strong> {t(lang, "parentIntro")}
      </p>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "parentWhatWeStore")}</p>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "parentRights")}</p>
      <ConsentForm lang={lang} token={token} initialStatus={info.status} />
    </Shell>
  );
}
