import { Suspense } from "react";
import { isChapterId } from "@/config/neetPattern";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getAdvancedCounts, getBuilderChapters, CHAPTER_TEST_SIZES } from "@/lib/tests/builder";
import { t } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { BuilderForm } from "./BuilderForm";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function NewTestPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <NewTest searchParams={searchParams} />
    </Suspense>
  );
}

async function NewTest({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const pre = [sp.chapter ?? []].flat().filter((c) => isChapterId(c));
  const { profile } = await requireStudent("/tests/new");
  const lang = profile.preferredLanguage;
  const [consent, chapters, advanced] = await Promise.all([getConsentState(profile), getBuilderChapters(lang, profile.exam), profile.exam === "jee-main" ? getAdvancedCounts() : undefined]);
  return (
    <Shell nav title={t(lang, "buildTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "buildHelp")}</p>
      {consent.tracking ? (
        <BuilderForm lang={lang} exam={profile.exam} chapters={chapters} sizes={[...CHAPTER_TEST_SIZES]} preselected={pre} advanced={advanced} startAdvanced={sp.level === "advanced"} />
      ) : (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      )}
      <Link href="/tests" className={linkCls}>
        {t(lang, "backToTests")}
      </Link>
    </Shell>
  );
}
