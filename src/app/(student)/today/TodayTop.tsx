import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { forgetChallenge } from "@/app/challenge/actions";
import { linkCls, secondaryButtonCls } from "@/app/ui";
import type { TodayView } from "@/lib/agent/today";
import type { ExamId } from "@/config/neetPattern";
import { CODE_RE } from "@/lib/challenge";
import { t, tf, type Lang } from "@/lib/i18n";
import { getJourney, nextStep } from "@/lib/journeyServer";
import type { PracticeState } from "@/lib/practiceServer";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { pickMain } from "@/lib/todayMain";
import { Doors, MainCard } from "./MainCard";

/** Top of Today for both exams: a waiting challenge, the one main button, the days done in a row, four doors. */
export async function TodayTop({ lang, studentId, exam, view, practice }: { lang: Lang; studentId: string; exam: ExamId; view: TodayView; practice: PracticeState | null }) {
  const db = await getSupabaseServer();
  const [journey, { count }, jar] = await Promise.all([
    getJourney(studentId, lang, exam).then((j) => nextStep(j, practice?.weak.map((w) => w.chapterId) ?? [])).catch(() => null),
    db.from("attempts").select("id", { count: "exact", head: true }).eq("student_id", studentId).not("submitted_at", "is", null),
    cookies(),
  ]);
  const code = jar.get("challenge")?.value ?? "";
  const due = practice?.due.length ?? 0;
  const action = pickMain({ openMission: !!view.openAttemptId, missionWaiting: !!view.mission?.testId && view.mission.status !== "done", answeredBefore: (count ?? 0) > 0, journey: !!journey, mistakesDue: due });
  return (
    <>
      {CODE_RE.test(code) && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <p className="font-semibold">{t(lang, "chWaiting")}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href={`/challenge/${code}`} className={secondaryButtonCls}>
              {t(lang, "chOpen")}
            </Link>
            <form action={forgetChallenge}>
              <button type="submit" className={`${linkCls} min-h-11`}>
                {t(lang, "chNo")}
              </button>
            </form>
          </div>
        </section>
      )}
      <MainCard lang={lang} action={action} view={view} journey={journey} due={due} />
      {view.streak > 0 && <p className="text-sm font-semibold">{view.streak === 1 ? t(lang, "tmStreak1") : tf(lang, "tmStreak", { n: view.streak })}</p>}
      <Doors lang={lang} />
    </>
  );
}

/** Everything else, one tap away and loaded after the top of the page. */
export function More({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <details id="more-tools" className="group scroll-mt-20 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between px-5 font-semibold text-brand-950 dark:text-white">
        {t(lang, "tmMore")}
        <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="flex flex-col gap-6 px-4 pb-5">
        <Suspense fallback={<p className="text-sm">…</p>}>{children}</Suspense>
      </div>
    </details>
  );
}
