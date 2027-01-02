import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { jeeNote } from "@/content/jee";
import type { JeeNote } from "@/content/jee/types";
import { requireStudent } from "@/lib/auth/dal";
import { t, type Lang } from "@/lib/i18n";
import { JEE_SOLVED_IDS, jeeSolution } from "@/lib/jee/solutions";
import { cachedHindi } from "@/lib/agent/translateServer";
import { noteChecked } from "@/lib/teacherServer";
import { hindiNote, noteItems } from "@/lib/jee/noteHindi";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { MathText } from "@/app/MathText";
import { QuestionPicture } from "@/app/QuestionPicture";
import { Shell, buttonCls, linkCls } from "@/app/ui";
import { PracticeItem } from "./Practice";

export const metadata = { title: "JEE notes" };

export default function NotePage({ params }: { params: Promise<{ chapterId: string }> }) {
  return (
    <Suspense fallback={<main className="p-6 text-sm">…</main>}>
      <Note params={params} />
    </Suspense>
  );
}

interface Solved {
  id: string;
  body: string;
  picture: string;
}

const SOLVED_SHOWN = 20;

/** Official questions of the chapter with a worked solution, newest first (RLS: approved questions of the student's exam, live solutions). */
async function solvedQuestions(chapterId: string, lang: Lang): Promise<Solved[]> {
  const db = await getSupabaseServer();
  const [{ data: own }, { data: stored }] = await Promise.all([
    db.from("questions").select("id, diagram_path").eq("chapter_id", chapterId).eq("picture_only", true).in("id", JEE_SOLVED_IDS),
    db
      .from("question_explanations")
      .select("question_id, lang, body, questions!inner(chapter_id, diagram_path, picture_only)")
      .eq("questions.chapter_id", chapterId)
      .eq("questions.picture_only", true)
      .like("checked_by", "%official-key")
      .is("withdrawn_at", null)
      .order("question_id", { ascending: false })
      .limit(SOLVED_SHOWN * 2),
  ]);
  const out = new Map<string, Solved>();
  const add = (id: string, body: string | undefined, path: string | null) => body && path && out.set(id, { id, body, picture: `/${path.replace(/^\/+/, "")}` });
  for (const x of stored ?? []) if (x.lang === lang || !out.has(x.question_id as string)) add(x.question_id as string, x.body as string, (x.questions as unknown as { diagram_path: string | null }).diagram_path);
  for (const x of own ?? []) if (!out.has(x.id as string)) add(x.id as string, jeeSolution(x.id as string)?.body, x.diagram_path as string | null);
  return [...out.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, SOLVED_SHOWN);
}

async function Note({ params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  const { profile } = await requireStudent(`/notes/${chapterId}`);
  if (profile.exam === "neet") redirect("/ncert");
  const note = jeeNote(chapterId);
  if (!note) notFound();
  const lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const [{ data: ch }, solved] = await Promise.all([db.from("chapters").select("name_en, name_hi").eq("id", chapterId).maybeSingle(), solvedQuestions(chapterId, profile.preferredLanguage)]);
  const name = ((lang === "hi" && ch?.name_hi) || ch?.name_en || t(lang, "jnTitle")) as string;
  const checked = await noteChecked(chapterId).catch(() => false);
  const hindi = lang === "hi" ? hindiNote(note, await cachedHindi(getSupabaseAdminServer(), "note", noteItems(note))) : null;
  return (
    <Shell nav title={name} lang={lang}>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, checked ? "jnTeacher" : "jnNoTeacher")}</p>
      <NoteBody lang={lang} note={hindi ?? note} hindi={!!hindi} solved={solved} />
    </Shell>
  );
}

const h2 = "text-xl font-semibold text-brand-950 dark:text-white";

export function NoteBody({ lang, note, solved, hindi = false }: { lang: Lang; note: JeeNote; solved: Solved[]; hindi?: boolean }) {
  return (
    <div className="flex flex-col gap-7">
      {lang !== "en" && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, hindi ? "jnHindi" : "jnEnglish")}</p>}
      <div className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">
        <MathText>{note.asks}</MathText>
      </div>
      <section className="flex flex-col gap-5">
        <h2 className={h2}>{t(lang, "jnIdeas")}</h2>
        {note.ideas.map((i) => (
          <div key={i.h} className="flex flex-col gap-2">
            <h3 className="font-semibold">{i.h}</h3>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed">
              {i.p.map((p) => (
                <li key={p}>
                  <MathText>{p}</MathText>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className={h2}>{t(lang, "jnSpot")}</h2>
        <dl className="flex flex-col divide-y divide-zinc-200 text-sm leading-relaxed dark:divide-zinc-800">
          {note.spot.map(([a, b]) => (
            <div key={a} className="flex flex-col gap-1 py-2">
              <dt className="font-medium">
                <MathText>{a}</MathText>
              </dt>
              <dd className="text-zinc-700 dark:text-zinc-300">
                <MathText>{b}</MathText>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
        <h2 className={h2}>{t(lang, "jnTraps")}</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed">
          {note.traps.map((p) => (
            <li key={p}>
              <MathText>{p}</MathText>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className={h2}>{t(lang, "jnPractice")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jnPracticeHelp")}</p>
        <ol className="flex flex-col gap-3">
          {note.practice.map((p, i) => (
            <PracticeItem key={p.id} lang={lang} n={i + 1} level={p.level} kind={p.kind} answer={p.key} question={<MathText>{p.q}</MathText>} options={p.options?.map((o) => <MathText key={o}>{o}</MathText>)} solution={<MathText>{p.sol}</MathText>} />
          ))}
        </ol>
      </section>
      {solved.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className={h2}>{t(lang, "jnSolved")}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jnSolvedHelp")}</p>
          <ol className="flex flex-col gap-4">
            {solved.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 text-sm">
                <p className="font-medium">{paperName(s.id)}</p>
                <QuestionPicture src={s.picture} whole alt={t(lang, "pictureQuestionAlt")} />
                <details className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <summary className="cursor-pointer font-semibold">{t(lang, "jnShow")}</summary>
                  <MathText className="mt-2 leading-relaxed">{s.body}</MathText>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Link href={`/tests/new?chapter=${note.chapterId}`} className={buttonCls}>
          {t(lang, "jnTest")}
        </Link>
        <Link href={`/tests/new?chapter=${note.chapterId}&level=advanced`} className={linkCls}>
          {t(lang, "jnTestAdv")}
        </Link>
        <Link href="/notes" className={linkCls}>
          {t(lang, "jnTitle")}
        </Link>
      </div>
    </div>
  );
}

/** "2026_JEE-Main_0408-S2_q24" → "JEE Main 2026, 8 April, Shift 2, Q24"; Advanced: year and paper (no number: IIT numbers each subject again). */
function paperName(id: string): string {
  const m = id.match(/^(\d{4})_JEE-Main_(\d\d)(\d\d)-S(\d)_q(\d+)$/);
  if (m) return `JEE Main ${m[1]}, ${Number(m[3])} ${["January", "February", "March", "April", "May", "June", "July", "August", "September"][Number(m[2]) - 1]}, Shift ${m[4]}, Q${m[5]}`;
  const a = id.match(/^(\d{4})_JEE-Advanced_P(\d)_/);
  return a ? `JEE Advanced ${a[1]}, Paper ${a[2]}` : id;
}
