import "server-only";
import { randomBytes } from "node:crypto";
import { JEE_NOTES, jeeNote } from "@/content/jee";
import type { JeeNote } from "@/content/jee/types";
import { alertAdmins } from "@/lib/agent/runs";
import { sourceHash } from "@/lib/agents/translator";
import { pageAll } from "@/lib/db/pageAll";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { nextForTeacher, type ReviewKind, type Reviewed } from "@/lib/teacher";

/** A teacher opens a private link (no account), sees one piece of content at a time and says right or wrong. No student data is shown. */
export interface TeacherLink { code: string; name: string; subjects: string[] }
const CODE = /^[0-9a-f]{32}$/;
/** A link is for one person's work, not for a script. */
const MAX_PER_DAY = 400;

export async function teacherLink(code: string): Promise<TeacherLink | null> {
  if (!CODE.test(code)) return null;
  const { data } = await getSupabaseAdminServer().from("teacher_links").select("code, teacher_name, subject_ids").eq("code", code).is("closed_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  return data ? { code: data.code, name: data.teacher_name, subjects: data.subject_ids } : null;
}

export async function createTeacherLink(name: string, subjects: string[], by: string): Promise<string> {
  const code = randomBytes(16).toString("hex");
  const { error } = await getSupabaseAdminServer().from("teacher_links").insert({ code, teacher_name: name, subject_ids: subjects, created_by: by });
  if (error) throw new Error(error.message);
  return code;
}

export const noteHash = (n: JeeNote) => sourceHash(JSON.stringify(n));
const subjectOfNote = (id: string) => (id.startsWith("mat") ? "mathematics" : id.startsWith("phy") ? "physics" : "chemistry");

export type TeacherItem =
  | { kind: "note"; id: string; hash: string; note: JeeNote; chapter: string }
  | { kind: "explanation"; id: string; hash: string; body: string; answer: string; stem: string | null; options: { label: string; text: string }[]; picture: string | null; whole: boolean };

const reviewsOf = (code?: string) =>
  pageAll<Reviewed & { code: string }>((a, b) => {
    const q = getSupabaseAdminServer().from("teacher_reviews").select("kind, ref_id, content_hash, verdict, code").order("ref_id").order("code").range(a, b);
    return code ? q.eq("code", code) : q;
  });

/** The next thing this teacher has not seen: chapter notes first (every student reads them), then explanations, newest papers first. */
export async function nextItem(link: TeacherLink): Promise<{ item: TeacherItem | null; done: number; left: number }> {
  const db = getSupabaseAdminServer();
  const [seen, explanations] = await Promise.all([
    reviewsOf(),
    pageAll<{ question_id: string; body: string }>((a, b) =>
      db.from("question_explanations").select("question_id, body, questions!inner(subject_id)").eq("lang", "en").eq("teacher_ok", false).is("withdrawn_at", null).in("questions.subject_id", link.subjects).order("question_id", { ascending: false }).range(a, b) as never,
    ),
  ]);
  const notes = JEE_NOTES.filter((n) => link.subjects.includes(subjectOfNote(n.chapterId)));
  const all = [
    ...notes.map((n) => ({ kind: "note" as ReviewKind, id: n.chapterId, hash: noteHash(n) })),
    ...explanations.map((e) => ({ kind: "explanation" as ReviewKind, id: e.question_id, hash: sourceHash(e.body) })),
  ];
  const { next, left } = nextForTeacher(all, seen);
  const done = seen.filter((r) => (r as { code: string }).code === link.code).length;
  if (!next) return { item: null, done, left };
  if (next.kind === "note") {
    const { data } = await db.from("chapters").select("name_en").eq("id", next.id).maybeSingle();
    return { item: { kind: "note", id: next.id, hash: next.hash, note: jeeNote(next.id)!, chapter: (data?.name_en as string) ?? next.id }, done, left };
  }
  const [{ data: q }, { data: e }] = await Promise.all([
    db.from("questions").select("stem_en, diagram_path, picture_only, question_options(label, text_en)").eq("id", next.id).single(),
    db.from("question_explanations").select("body, answer").eq("question_id", next.id).eq("lang", "en").single(),
  ]);
  const options = ((q?.question_options ?? []) as { label: string; text_en: string | null }[]).sort((a, b) => a.label.localeCompare(b.label)).map((o) => ({ label: o.label, text: o.text_en ?? "" }));
  return {
    item: { kind: "explanation", id: next.id, hash: next.hash, body: e!.body as string, answer: e!.answer as string, stem: q?.picture_only ? null : ((q?.stem_en as string) ?? null), options: q?.picture_only ? [] : options, picture: q?.diagram_path ? `/${(q.diagram_path as string).replace(/^\/+/, "")}` : null, whole: !!q?.picture_only },
    done,
    left,
  };
}

/** Saves a verdict. "ok" marks the text as checked; "problem" takes an explanation away from students at once and tells the admin. */
export async function saveReview(link: TeacherLink, r: { kind: ReviewKind; id: string; hash: string; verdict: "ok" | "problem"; note: string }): Promise<boolean> {
  const db = getSupabaseAdminServer();
  const { count } = await db.from("teacher_reviews").select("ref_id", { count: "exact", head: true }).eq("code", link.code).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) >= MAX_PER_DAY) return false;
  // the verdict counts only for the text the teacher saw, and only inside the teacher's own subjects
  if (r.kind === "note") {
    const n = jeeNote(r.id);
    if (!n || noteHash(n) !== r.hash || !link.subjects.includes(subjectOfNote(r.id))) return false;
  } else {
    const { data } = await db.from("question_explanations").select("body, questions!inner(subject_id)").eq("question_id", r.id).eq("lang", "en").maybeSingle();
    if (!data || sourceHash(data.body as string) !== r.hash || !link.subjects.includes((data.questions as unknown as { subject_id: string }).subject_id)) return false;
  }
  const { error } = await db.from("teacher_reviews").upsert({ kind: r.kind, ref_id: r.id, code: link.code, verdict: r.verdict, note: r.note || null, content_hash: r.hash, handled_at: null }, { onConflict: "kind,ref_id,code" });
  if (error) return false;
  if (r.kind === "explanation") {
    if (r.verdict === "ok") await db.from("question_explanations").update({ teacher_ok: true }).eq("question_id", r.id).eq("lang", "en");
    else await db.from("question_explanations").update({ withdrawn_at: new Date().toISOString(), teacher_ok: false }).eq("question_id", r.id);
  }
  if (r.verdict === "problem") await alertAdmins(`Teacher found a mistake (${r.id})`, `${link.name} marked ${r.kind} ${r.id} as wrong.\n\n${r.note}\n\n${r.kind === "explanation" ? "Students no longer see this explanation." : "The note is still shown: please correct it."}`);
  return true;
}

/** Chapters whose present note text a teacher found right, and nobody found wrong. */
export async function noteChecked(chapterId: string): Promise<boolean> {
  const n = jeeNote(chapterId);
  if (!n) return false;
  const { data } = await getSupabaseAdminServer().from("teacher_reviews").select("verdict").eq("kind", "note").eq("ref_id", chapterId).eq("content_hash", noteHash(n));
  return !!data?.length && data.every((r) => r.verdict === "ok");
}

export async function teacherOverview() {
  const db = getSupabaseAdminServer();
  const [{ data: links }, { data: open }, reviews, { count: live }, { count: ok }] = await Promise.all([
    db.from("teacher_links").select("code, teacher_name, subject_ids, expires_at, closed_at").order("created_at", { ascending: false }).limit(50),
    db.from("teacher_reviews").select("kind, ref_id, code, note, created_at").eq("verdict", "problem").is("handled_at", null).order("created_at").limit(100),
    reviewsOf(),
    db.from("question_explanations").select("id", { count: "exact", head: true }).eq("lang", "en").is("withdrawn_at", null),
    db.from("question_explanations").select("id", { count: "exact", head: true }).eq("lang", "en").eq("teacher_ok", true),
  ]);
  const notesOk = new Set(reviews.filter((r) => r.kind === "note" && r.verdict === "ok").map((r) => r.ref_id)).size;
  return { links: links ?? [], open: open ?? [], reviews, live: live ?? 0, ok: ok ?? 0, notes: JEE_NOTES.length, notesOk };
}
