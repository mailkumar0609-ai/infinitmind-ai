"use server";

import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { askCoach, askPhoto, readPhotoForStudent, solveCheckedForStudent, askSocratic, askTutor, explainForStudent, planForStudent, reportExplanation, type ExplanationView, type PlanView, type CoachView, type PhotoReadView, type PhotoView, type SocraticView, type TutorView } from "@/lib/rag/server";
import type { Lang } from "@/lib/i18n";
import { isOverloaded } from "@/lib/llm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;

export type Guarded<T> = T | { status: "consent" | "error" | "busy" };

/** Signed-in, onboarded student who may be tracked (parental consent for under-18s, DPDP Act), or null. */
async function trackedStudent(): Promise<{ id: string; lang: Lang; jee: boolean } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const profile = await getProfile();
  if (!profile?.onboarded) return null;
  if (!(await getConsentState(profile)).tracking) return null;
  return { id: user.id, lang: profile.preferredLanguage, jee: profile.exam === "jee-main" };
}

async function guarded<T>(fn: (s: { id: string; lang: Lang; jee: boolean }) => Promise<T>): Promise<Guarded<T>> {
  const s = await trackedStudent();
  if (!s) return { status: "consent" };
  try {
    return await fn(s);
  } catch (e) {
    console.error("ai helper failed", e);
    // the AI service is overloaded or rate-limited: "busy, try again in a minute", not "something went wrong"
    return { status: isOverloaded(e) ? "busy" : "error" };
  }
}

export async function askAction(_prev: Guarded<TutorView> | null, fd: FormData): Promise<Guarded<TutorView>> {
  const question = String(fd.get("question") ?? "");
  return guarded((s) => askTutor(s.id, question, s.lang, s.jee));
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

/** history: the conversation so far as JSON [{role: "student" | "tutor", text}], ending with the student's message. */
export async function socraticAction(history: string): Promise<Guarded<SocraticView>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(history).slice(0, 24000));
  } catch {
    return { status: "error" };
  }
  return guarded((s) => askSocratic(s.id, parsed, s.lang));
}

/** A downsized photo of a question (JPEG/PNG/WebP, base64). Not stored. */
export async function photoAction(mediaType: string, base64: string): Promise<Guarded<PhotoView>> {
  return guarded((s) => askPhoto(s.id, String(mediaType), String(base64), s.lang));
}

export async function coachAction(_prev: Guarded<CoachView> | null, fd: FormData): Promise<Guarded<CoachView>> {
  const task = String(fd.get("task") ?? "");
  const profile = await getProfile();
  return guarded((s) => askCoach(s.id, task, s.lang, profile?.studyStage ?? "class12", profile?.targetYear ?? null));
}

/** Photo step 1: read it and return the text for the student to check. */
export async function photoReadAction(mediaType: string, base64: string): Promise<Guarded<PhotoReadView>> {
  return guarded((s) => readPhotoForStudent(s.id, String(mediaType), String(base64), s.lang, s.jee));
}

/** Photo step 2: solve the checked text. */
export async function photoSolveAction(ticket: string, question: string, options: string, kind: "numerical" | "theory"): Promise<Guarded<PhotoView>> {
  return guarded((s) => solveCheckedForStudent(s.id, String(ticket).slice(0, 300), String(question).slice(0, 2000), String(options).slice(0, 1200), kind === "theory" ? "theory" : "numerical", s.lang, s.jee));
}
