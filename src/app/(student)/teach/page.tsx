import { Suspense } from "react";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { SUBJECTS, subjectOrder, type SubjectId } from "@/config/neetPattern";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";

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

/** Every class that is ready (approved lesson), by subject and chapter; the ones the student has finished are marked. */
async function Classes() {
  const { profile } = await requireStudent("/teach");
  const lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const [{ data: rows }, { data: done }] = await Promise.all([
    db.from("lessons").select("section_id, chapter_id, ncert_sections(section_no, title_en), chapters(name_en, name_hi, subject_id, ncert_class, ncert_chapter_no)").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(2000),
    db.from("class_sessions").select("section_id").limit(1000),
  ]);
  const finished = new Set((done ?? []).map((d) => d.section_id as string));
  const list = ((rows ?? []) as unknown as Row[]).filter((r) => r.ncert_sections && r.chapters && SUBJECTS.includes(r.chapters.subject_id as SubjectId));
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
    <Shell nav title={t(lang, "classLibTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "classLibHelp")}</p>
      {list.length === 0 ? (
        <p className="text-sm">{t(lang, "classLibNone")}</p>
      ) : (
        <>
          <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">{tf(lang, "classLibCount", { n: list.length })}</p>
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
        </>
      )}
    </Shell>
  );
}
