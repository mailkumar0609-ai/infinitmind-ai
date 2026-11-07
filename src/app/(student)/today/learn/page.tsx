import { Suspense } from "react";
import Link from "next/link";
import { after, connection } from "next/server";
import { cachedHindi, translateItems, translateQuestions } from "@/lib/agent/translateServer";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { indiaDate } from "@/lib/agents/studyAgent";
import type { TeachPayload } from "@/lib/agent/teachServer";
import { startTest } from "@/app/(student)/tests/actions";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

/** Teach first: today's short lesson from the student's own mistakes, then one tap into the questions. */
export default function LearnPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Learn />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";
const day = (lang: Lang, iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

async function Learn() {
  await connection();
  const { user, profile } = await requireStudent("/today/learn");
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const today = indiaDate();
  const { data: m } = consent.tracking
    ? await (await getSupabaseServer()).from("daily_missions").select("id, test_id, status, teach, teach_seen_at").eq("mission_date", today).maybeSingle()
    : { data: null };
  const teach = (m?.teach as TeachPayload | null) ?? null;
  if (!m || !teach) {
    return (
      <Shell nav title={t(lang, "teachTitle")} lang={lang}>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "teachNone")}</p>
        <Link href="/today" className={`${buttonCls} self-start`}>
          {t(lang, "bpBackToday")}
        </Link>
      </Shell>
    );
  }
  // opened: recorded once (to measure whether learning first helps); the student's own row only
  if (!m.teach_seen_at) await getSupabaseAdminServer().from("daily_missions").update({ teach_seen_at: new Date().toISOString() }).eq("id", m.id).eq("student_id", user.id).is("teach_seen_at", null);
  const hi = lang === "hi";
  // Hindi-medium: each NCERT line in Hindi (checked twice) with the book's English under it; missing ones are
  // translated after this page is sent
  const lineHi = hi ? await cachedHindi(await getSupabaseServer(), "line", teach.lines.map((l) => ({ id: l.id, text: l.text }))) : new Map<string, string>();
  if (hi && (lineHi.size < teach.lines.length || (teach.example && !teach.example.stemHi))) {
    const admin = getSupabaseAdminServer();
    const exId = teach.example && !teach.example.stemHi ? teach.example.questionId : null;
    after(() =>
      translateItems(admin, "line", teach.lines.map((l) => ({ id: l.id, text: l.text })), { purpose: "translate-live" })
        .then(() => (exId ? translateQuestions(admin, [exId], { purpose: "translate-live" }) : null))
        .then(() => undefined),
    );
  }
  const ex = teach.example;

  return (
    <Shell nav title={t(lang, "teachTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "teachIntro")}</p>

      {teach.lines.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "teachLinesTitle")}</h2>
          {hi && <p className="text-xs text-zinc-500">{t(lang, "teachEnglishNote")}</p>}
          <ol className="flex flex-col gap-4">
            {teach.lines.map((l) => (
              <li key={l.id} className="flex flex-col gap-2">
                <blockquote className="border-l-4 border-brand-500 pl-3 text-base leading-relaxed text-zinc-900 dark:text-zinc-100">
                  {lineHi.get(l.id) ?? l.text}
                  {lineHi.has(l.id) && <span className="mt-1 block text-sm text-zinc-500">{l.text}</span>}
                </blockquote>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {l.section && <span>NCERT {l.section}</span>}
                  {l.asked > 0 && <span>{tf(lang, "teachAsked", { n: l.asked })}</span>}
                  {l.missed > 0 && <span className="font-semibold text-red-700 dark:text-red-400">{tf(lang, "teachMissed", { n: l.missed })}</span>}
                  <Link href={`/ncert/read/${l.chapterId}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                    {t(lang, "teachReadChapter")}
                  </Link>
                </p>
                {l.card && (
                  <details className="rounded-xl bg-brand-50 p-3 text-sm dark:bg-brand-950/40">
                    <summary className="cursor-pointer font-medium text-brand-900 dark:text-brand-100">
                      {t(lang, "teachCheck")}: {l.card.prompt}
                    </summary>
                    <p className="pt-2 text-brand-950 dark:text-brand-50">{l.card.answer}</p>
                  </details>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {ex && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "teachExampleTitle")}</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed">{(hi && ex.stemHi) || ex.stem}</p>
          {ex.hasDiagram && <p className="text-xs text-zinc-500">{t(lang, "teachHasFigure")}</p>}
          <ul className="flex flex-col gap-1.5">
            {ex.options.map((o) => {
              const right = o.label === ex.answer;
              const mine = o.label === ex.chosen;
              return (
                <li
                  key={o.label}
                  className={`rounded-lg border px-3 py-2 text-sm ${right ? "border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40" : mine ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40" : "border-zinc-200 dark:border-zinc-800"}`}
                >
                  <span className="font-semibold">{o.label}.</span> {(hi && o.textHi) || o.text}
                  {right && <span className="ml-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">✓ {t(lang, "teachRight")}</span>}
                  {mine && !right && <span className="ml-2 text-xs font-semibold text-red-700 dark:text-red-400">{t(lang, "teachYours")}</span>}
                </li>
              );
            })}
          </ul>
          {ex.lineId && teach.lines.find((l) => l.id === ex.lineId) && (
            <p className="rounded-xl bg-zinc-50 p-3 text-sm leading-relaxed dark:bg-zinc-800/60">
              <span className="font-semibold">{t(lang, "teachWhy")} </span>
              {teach.lines.find((l) => l.id === ex.lineId)!.text}
            </p>
          )}
        </section>
      )}

      {teach.trap && (
        <section className="flex flex-col gap-2 rounded-2xl bg-amber-50 p-5 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
          <h2 className="text-base font-semibold">{t(lang, "teachTrapTitle")}</h2>
          <p className="text-sm leading-relaxed">{t(lang, `trap_${teach.trap}` as MsgKey)}</p>
        </section>
      )}

      {teach.retest.length > 0 && (
        <section className={card}>
          <h2 className="text-base font-semibold">{t(lang, "teachRetestTitle")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {teach.retest.map((r) => (
              <li key={r.lineId}>
                <span className="text-xs text-zinc-500">{tf(lang, "teachLearnedOn", { d: day(lang, r.taughtOn) })} </span>
                {r.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {m.status !== "done" && m.test_id ? (
        <form action={startTest}>
          <input type="hidden" name="testId" value={m.test_id} />
          <button type="submit" className={`${buttonCls} min-h-12 w-full text-base`}>
            {t(lang, "teachStart")}
          </button>
        </form>
      ) : (
        <Link href="/today" className={linkCls}>
          {t(lang, "bpBackToday")}
        </Link>
      )}
    </Shell>
  );
}
