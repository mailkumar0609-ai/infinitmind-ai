"use server";

import { redirect } from "next/navigation";
import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { SECTION_ID_RE } from "@/lib/lessonMark";
import { classPracticeIds, finishClass } from "@/lib/agent/classSessionServer";
import { createQuestionListTest } from "@/lib/tests/builder";
import { startTest } from "@/app/(student)/tests/actions";
import { askAction, type Guarded } from "@/app/(student)/ask/actions";
import type { TutorView } from "@/lib/rag/server";
import { getSupabaseServer } from "@/lib/supabaseServer";

/**
 * A class answer counts for the student's progress only with tracking consent (parental consent for under-18s); without
 * it the class still works, nothing is saved.
 */
export async function finishClassAction(sectionId: string, picked: (string | null)[]): Promise<{ saved: boolean; correct?: number; total?: number }> {
  if (!SECTION_ID_RE.test(sectionId) || !Array.isArray(picked) || picked.length > 10) return { saved: false };
  const user = await getSessionUser();
  const profile = await getProfile();
  if (!user || !profile?.onboarded || !(await getConsentState(profile)).tracking) return { saved: false };
  const clean = picked.map((p) => (typeof p === "string" && /^[A-D]$/.test(p) ? p : null));
  const r = await finishClass(user.id, sectionId, clean).catch(() => null);
  return r ? { saved: true, ...r } : { saved: false };
}

/** After class: a short test of real NEET questions on the section. */
export async function startClassPractice(fd: FormData): Promise<void> {
  const sectionId = String(fd.get("section") ?? "");
  if (!SECTION_ID_RE.test(sectionId)) redirect("/today");
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/teach/${sectionId}`);
  const ids = await classPracticeIds(sectionId, user.id);
  if (ids.length < 3) redirect(`/teach/${sectionId}?e=practiceNone`);
  const out = await createQuestionListTest(user.id, ids, `Class practice (${ids.length} questions)`, 1);
  if (!out.ok) redirect(`/teach/${sectionId}?e=${out.error}`);
  const f = new FormData();
  f.set("testId", out.testId);
  await startTest(f);
}

/**
 * A doubt asked in the middle of a class. It goes through the same grounded tutor as the Ask page (NCERT passages with
 * citations, the student's daily doubt allowance, parental-consent rule), with the section title added so a short
 * question like "why?" is answered for this section.
 */
export async function classDoubtAction(_prev: Guarded<TutorView> | null, fd: FormData): Promise<Guarded<TutorView>> {
  const sectionId = String(fd.get("section") ?? "");
  const question = String(fd.get("question") ?? "").trim();
  if (!SECTION_ID_RE.test(sectionId) || question.length < 5) return { status: "invalid" } as Guarded<TutorView>;
  const db = await getSupabaseServer();
  const { data: sec } = await db.from("ncert_sections").select("title_en").eq("id", sectionId).maybeSingle();
  const composed = new FormData();
  composed.set("question", `${sec?.title_en ? `${sec.title_en}: ` : ""}${question}`.slice(0, 500));
  return askAction(null, composed);
}
