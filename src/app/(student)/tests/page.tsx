import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { listTests, type TestListItem } from "@/lib/tests/data";
import { t, type Lang } from "@/lib/i18n";
import { Shell, Loading, buttonCls, secondaryButtonCls, linkCls } from "@/app/ui";
import { startTest } from "./actions";

export default function TestsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Tests />
    </Suspense>
  );
}

async function Tests() {
  const { user, profile } = await requireStudent("/tests");
  const lang = profile.preferredLanguage;
  const [consent, tests] = await Promise.all([getConsentState(profile), listTests(user.id, profile.exam)]);
  const mine = tests.filter((x) => x.mine).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const papers = tests.filter((x) => !x.mine);

  return (
    <Shell nav title={t(lang, "testsTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "testsHelp")}</p>
      {consent.tracking ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-brand-900 dark:bg-brand-950/30">
          <p className="text-sm">{t(lang, "practiceBuildHelp")}</p>
          <Link href="/tests/new" className={`${buttonCls} shrink-0 self-start sm:self-auto`}>
            {t(lang, "practiceBuild")}
          </Link>
        </div>
      ) : (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      )}

      {consent.tracking && (
        <Link href="/journey" className={`${secondaryButtonCls} self-start`}>
          {t(lang, "joToday")}
        </Link>
      )}
      <Link href="/search" className={`${secondaryButtonCls} self-start`}>
        {t(lang, "srTitle")}
      </Link>

      {mine.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "yourTests")}</h2>
          <TestList items={mine} lang={lang} canStart={consent.tracking} />
        </section>
      )}

      <section className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "pastPapers")}</h2>
        {papers.length === 0 && <p className="text-sm">{t(lang, "noTests")}</p>}
        <TestList items={papers} lang={lang} canStart={consent.tracking} />
      </section>
    </Shell>
  );
}

function TestList({ items, lang, canStart }: { items: TestListItem[]; lang: Lang; canStart: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
      {items.map((x) => (
        <li key={x.testId} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="font-medium">{x.title}</p>
            <p className="text-xs text-zinc-500">
              {x.questionCount} {t(lang, "questionsWord")} · {x.durationMin} {t(lang, "minutes")}
              {x.state === "submitted" ? ` · ${t(lang, "submittedTest")}` : ""}
            </p>
          </div>
          {x.state === "in_progress" && x.attemptId ? (
            <Link href={`/attempts/${x.attemptId}`} className={`${buttonCls} shrink-0`}>
              {t(lang, "resumeTest")}
            </Link>
          ) : (
            <div className="flex shrink-0 gap-2">
              {x.state === "submitted" && x.attemptId && (
                <Link href={`/attempts/${x.attemptId}/report`} className={secondaryButtonCls}>
                  {t(lang, "viewSubmission")}
                </Link>
              )}
              {canStart && (
                <form action={startTest}>
                  <input type="hidden" name="testId" value={x.testId} />
                  <button type="submit" className={buttonCls}>
                    {t(lang, x.state === "submitted" ? "retakeShort" : "startTest")}
                  </button>
                </form>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
