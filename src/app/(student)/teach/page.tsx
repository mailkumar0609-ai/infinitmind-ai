import { Suspense } from "react";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { EXAM_SUBJECTS, SUBJECTS, subjectOrder, type SubjectId } from "@/config/neetPattern";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";
import { classSchedule, type ClassSchedule, type ScheduledClass } from "@/lib/agent/classSessionServer";

export default function ClassesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Classes />
    </Suspense>
  );
}

type Row = {
  section_id: string;
  chapter_id: string;
  ncert_sections: { section_no: string; title_en: string } | null;
  chapters: { name_en: string; name_hi: string | null; subject_id: string; ncert_class: number; ncert_chapter_no: number } | null;
};

/**
 * The class schedule: today's classes with one "Start class" button, the next days, how classes run, and (folded) every
 * ready class by subject and chapter, finished ones ticked.
 */
async function Classes() {
  const { user, profile } = await requireStudent("/teach");
  const lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const [schedule, { data: rows }, { data: done }] = await Promise.all([
    classSchedule(user.id).catch(() => null),
    db.from("lessons").select("section_id, chapter_id, ncert_sections(section_no, title_en), chapters(name_en, name_hi, subject_id, ncert_class, ncert_chapter_no)").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(2000),
    db.from("class_sessions").select("section_id").limit(1000),
  ]);
  const finished = new Set((done ?? []).map((d) => d.section_id as string));
  const list = ((rows ?? []) as unknown as Row[]).filter((r) => r.ncert_sections && r.chapters && EXAM_SUBJECTS[profile.exam].includes(r.chapters.subject_id as SubjectId));
  // printed order: 5.2 before 5.10
  const secKey = (n: string) => n.split(".").map((x) => x.padStart(3, "0")).join(".");
  const bySubject = new Map<string, Map<string, Row[]>>();
  for (const r of list) {
    const sub = bySubject.get(r.chapters!.subject_id) ?? new Map<string, Row[]>();
    sub.set(r.chapter_id, [...(sub.get(r.chapter_id) ?? []), r]);
    bySubject.set(r.chapters!.subject_id, sub);
  }
  const subjects = [...bySubject.keys()].sort((a, b) => subjectOrder(a as SubjectId) - subjectOrder(b as SubjectId));
  return (
    <Shell nav title={t(lang, "schedTitle")} lang={lang}>
      {profile.exam !== "neet" ? <p className="text-sm">{t(lang, "jeeLessonsNote")}</p> : schedule ? <Schedule lang={lang} s={schedule} /> : <p className="text-sm">{t(lang, "classLibNone")}</p>}
      {list.length > 0 && (
        <details className="group rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="flex min-h-14 cursor-pointer items-center justify-between px-5 font-semibold text-brand-950 dark:text-white">
            {t(lang, "classLibAll")} · {tf(lang, "classLibCount", { n: list.length })}
            <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="flex flex-col gap-4 px-4 pb-5">
          {subjects.map((s) => {
            const chapters = [...bySubject.get(s)!.entries()].sort((a, b) => a[1][0].chapters!.ncert_class - b[1][0].chapters!.ncert_class || a[1][0].chapters!.ncert_chapter_no - b[1][0].chapters!.ncert_chapter_no);
            return (
              <section key={s} className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, s as SubjectId)}</h2>
                {chapters.map(([cid, secs]) => {
                  const c = secs[0].chapters!;
                  return (
                    <div key={cid} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                      <p className="mb-2 text-sm font-semibold">
                        {tf(lang, "classLibClassNo", { c: c.ncert_class, n: c.ncert_chapter_no })} · {(lang === "hi" && c.name_hi) || c.name_en}
                      </p>
                      <ul className="flex flex-col gap-1">
                        {secs
                          .sort((a, b) => secKey(a.ncert_sections!.section_no).localeCompare(secKey(b.ncert_sections!.section_no)))
                          .map((r) => (
                            <li key={r.section_id}>
                              <Link href={`/teach/${r.section_id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-md px-2 py-1 text-sm hover:bg-brand-50 dark:hover:bg-brand-950/40">
                                <span>
                                  ▶ {r.ncert_sections!.section_no} {r.ncert_sections!.title_en}
                                </span>
                                {finished.has(r.section_id) && <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400">✓ {t(lang, "classLibDone")}</span>}
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  );
                })}
              </section>
            );
          })}
          </div>
        </details>
      )}
    </Shell>
  );
}

const subjectName = (lang: Lang, s: string) => (SUBJECTS.includes(s as SubjectId) ? t(lang, s as SubjectId) : s);

/** "Tomorrow", then "Wed, 11 Nov" (in the student's language, India time). */
function dayLabel(lang: Lang, d: number) {
  if (d === 1) return t(lang, "schedTomorrow");
  const date = new Date(Date.now() + d * 86_400_000);
  return date.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function ClassRow({ lang, c, status }: { lang: Lang; c: ScheduledClass; status: "done" | "next" | "later" | null }) {
  return (
    <li className={`flex items-center gap-3 rounded-xl border p-3 ${status === "next" ? "border-brand-400 bg-brand-50 dark:border-brand-600 dark:bg-brand-950/40" : "border-zinc-200 dark:border-zinc-800"}`}>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {subjectName(lang, c.subject)} · {c.chapterName}
        </p>
        <Link href={`/teach/${c.sectionId}`} className="text-sm font-semibold hover:underline">
          {c.title}
        </Link>
      </div>
      {status === "done" && c.last && <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400">{tf(lang, "schedDone", { c: c.last.correct, n: c.last.total })}</span>}
      {status === "next" && <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">{t(lang, "schedNext")}</span>}
      {status === "later" && <span className="shrink-0 text-xs text-zinc-500">{t(lang, "schedLater")}</span>}
    </li>
  );
}

function Schedule({ lang, s }: { lang: Lang; s: ClassSchedule }) {
  const open = s.today.find((c) => !c.doneToday);
  const pct = s.total ? Math.round((s.finished / s.total) * 100) : 0;
  return (
    <>
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">{tf(lang, "schedProgress", { d: s.finished, n: s.total })}</span>
          <span className="tabular-nums text-zinc-500">{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden>
          <div className="h-full bg-brand-600" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <section aria-labelledby="sched-today" className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-white p-4 dark:border-brand-800 dark:bg-zinc-900">
        <h2 id="sched-today" className="text-lg font-semibold text-brand-950 dark:text-white">
          {t(lang, "schedToday")}
        </h2>
        {s.today.length === 0 && <p className="text-sm">{t(lang, "schedEmptyToday")}</p>}
        <ol className="flex flex-col gap-2">
          {s.today.map((c) => (
            <ClassRow key={c.sectionId} lang={lang} c={c} status={c.doneToday ? "done" : c.sectionId === open?.sectionId ? "next" : "later"} />
          ))}
        </ol>
        {open ? (
          <Link href={`/teach/${open.sectionId}`} className={`${buttonCls} self-start`}>
            ▶ {t(lang, s.today.some((c) => c.doneToday) ? "schedStartNext" : "schedStart")}
          </Link>
        ) : (
          <>
            <p className="text-sm text-emerald-700 dark:text-emerald-400">{t(lang, "schedTodayDone")}</p>
            {s.next && (
              <Link href={`/teach/${s.next.sectionId}`} className={`${buttonCls} self-start`}>
                ▶ {t(lang, "schedStartTomorrow")}
              </Link>
            )}
          </>
        )}
      </section>

      {s.upcoming.length > 0 && (
        <section aria-labelledby="sched-up" className="flex flex-col gap-3">
          <h2 id="sched-up" className="text-lg font-semibold text-brand-950 dark:text-white">
            {t(lang, "schedUpcoming")}
          </h2>
          {s.upcoming.map((day, d) => (
            <div key={d} className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">{dayLabel(lang, d + 1)}</p>
              <ol className="flex flex-col gap-2">
                {day.map((c) => (
                  <ClassRow key={c.sectionId} lang={lang} c={c} status={null} />
                ))}
              </ol>
            </div>
          ))}
        </section>
      )}

      <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        {t(lang, "betaNote")}
      </p>

      <section className="flex flex-col gap-1 rounded-2xl bg-zinc-50 p-4 text-sm dark:bg-zinc-900/60">
        <h2 className="font-semibold">{t(lang, "schedHowTitle")}</h2>
        <p>{tf(lang, "schedHow1", { n: s.perDay })}</p>
        <p>{t(lang, "schedHow2")}</p>
        <p>{t(lang, "schedHow3")}</p>
        <p>{t(lang, "schedHow4")}</p>
      </section>
      <Link href="/today" className={linkCls}>
        {t(lang, "navToday")}
      </Link>
    </>
  );
}
