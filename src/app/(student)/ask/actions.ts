"use server";

import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { askTutor, explainForStudent, planForStudent, reportExplanation, type ExplanationView, type PlanView, type TutorView } from "@/lib/rag/server";
import type { Lang } from "@/lib/i18n";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;

export type Guarded<T> = T | { status: "consent" | "error" };

/** Signed-in, onboarded student who may be tracked (parental consent for under-18s, DPDP Act), or null. */
async function trackedStudent(): Promise<{ id: string; lang: Lang } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const profile = await getProfile();
  if (!profile?.onboarded) return null;
  if (!(await getConsentState(profile)).tracking) return null;
  return { id: user.id, lang: profile.preferredLanguage };
}

async function guarded<T>(fn: (s: { id: string; lang: Lang }) => Promise<T>): Promise<Guarded<T>> {
  const s = await trackedStudent();
  if (!s) return { status: "consent" };
  try {
    return await fn(s);
  } catch (e) {
    console.error("ai helper failed", e);
    return { status: "error" };
  }
}

export async function askAction(_prev: Guarded<TutorView> | null, fd: FormData): Promise<Guarded<TutorView>> {
  const question = String(fd.get("question") ?? "");
  return guarded((s) => askTutor(s.id, question, s.lang));
}

export async function explainAction(attemptId: string, questionId: string): Promise<Guarded<ExplanationView>> {
  if (!UUID.test(attemptId) || !QID.test(questionId)) return { status: "invalid" };
  return guarded((s) => explainForStudent(s.id, attemptId, questionId, s.lang));
}

export async function reportExplanationAction(explanationId: string, note: string): Promise<boolean> {
  if (!UUID.test(explanationId)) return false;
  const s = await trackedStudent();
  if (!s) return false;
  return reportExplanation(s.id, explanationId, String(note ?? ""));
}

export async function planAction(_prev: Guarded<PlanView> | null, fd: FormData): Promise<Guarded<PlanView>> {
  const request = String(fd.get("request") ?? "");
  return guarded((s) => planForStudent(s.id, request, s.lang));
}
