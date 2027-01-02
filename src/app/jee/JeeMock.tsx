import Link from "next/link";
import { getConsentState, type StudentProfile } from "@/lib/auth/dal";
import { getMockView } from "@/lib/agent/weeklyMock";
import { t, tf, type MsgKey } from "@/lib/i18n";
import { getAdvancedMocks } from "@/lib/jee/advancedMockServer";
import { AdvancedMock } from "./AdvancedMock";
import { startTest } from "@/app/(student)/tests/actions";
import { Shell, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";

/** The weekly all-India JEE Main mock: one 75-question paper of official questions for every JEE student. */
export async function JeeMock({ profile, userId, error }: { profile: StudentProfile; userId: string; error?: string }) {
  const lang = profile.preferredLanguage;
  const [consent, v, advanced] = await Promise.all([getConsentState(profile), getMockView("jee-main"), getAdvancedMocks(userId)]);
  const known = (["errBuildLimit", "errNotEnough", "errBuildFailed"] as MsgKey[]).find((k) => k === error) ?? null;
  const closes = v.closesAt
    ? new Date(Date.parse(v.closesAt) - 1000).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : "";
  const first = profile.jeeGoal === "advanced";
  const advancedMock = <AdvancedMock lang={lang} mocks={advanced} canStart={consent.tracking} error={known} />;
  return (
    <Shell nav title={t(lang, first ? "tileMock" : "jeeMockTitle")} lang={lang}>
      {first && advancedMock}
      {first && <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "jeeMockTitle")}</h2>}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jeeMockHelp")}</p>
      <section className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
        <p className="font-semibold">{v.title}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          75 · 180 min · +4 / −1 · {tf(lang, "mockCloses", { d: closes })}
        </p>
        {v.rank && (
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-lg font-semibold tabular-nums">
            <span>{tf(lang, "mockRank", { r: v.rank.rank, n: v.rank.participants })}</span>
            <span>{tf(lang, "mockPercentile", { p: v.rank.percentile.toFixed(1) })}</span>
            <span>{tf(lang, "mockScore", { s: v.rank.score, m: v.rank.maxScore })}</span>
          </p>
        )}
        {v.rank && v.rank.participants < 20 && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jeeMockEarly")}</p>}
        {!consent.tracking ? (
          <p className="text-sm">
            {t(lang, "needConsentForTests")}{" "}
            <Link href="/profile" className={linkCls}>
              {t(lang, "openProfile")}
            </Link>
          </p>
        ) : v.state === "in_progress" && v.attemptId ? (
          <Link href={`/attempts/${v.attemptId}`} className={`${buttonCls} self-start`}>
            {t(lang, "mockResume")}
          </Link>
        ) : v.state === "submitted" && v.attemptId ? (
          <Link href={`/attempts/${v.attemptId}/report`} className={`${secondaryButtonCls} self-start`}>
            {t(lang, "mockSeeReport")}
          </Link>
        ) : (
          <form action={startTest}>
            <input type="hidden" name="testId" value={v.testId} />
            <button type="submit" className={buttonCls}>
              {t(lang, "mockStart")}
            </button>
          </form>
        )}
      </section>
      {v.past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "mockPast")}</h2>
          <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {v.past.map((p) => (
              <li key={p.title} className="flex justify-between gap-2 py-2">
                <span>{p.title}</span>
                <span className="shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400">{p.rank !== null ? `${tf(lang, "mockRank", { r: p.rank, n: p.participants ?? 0 })} · ${p.score}/${p.maxScore}` : t(lang, "mockNotTaken")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!first && advancedMock}
      <Link href="/tests" className={linkCls}>
        {t(lang, "jeeToolPapers")}
      </Link>
    </Shell>
  );
}
