import { parseTargetScore, TARGET_RANGE } from "@/lib/goal";
import { fromPrepChoice, prepChoice, type ExamId, type JeeGoal } from "@/config/neetPattern";
/** Server-side validation for sign-in, onboarding and profile forms. Never trust the client. */
import { z } from "zod";
import type { MsgKey } from "@/lib/i18n";

export const STUDY_STAGES = ["class11", "class12", "dropper"] as const;

/** NEET years a student can pick: this year (if the exam is still ahead) up to 3 years out. */
export function targetYearOptions(now: Date): number[] {
  const y = now.getFullYear();
  const first = now.getMonth() >= 5 ? y + 1 : y; // NEET UG is held in May; from June the next exam is next year
  return [first, first + 1, first + 2, first + 3];
}

const email = z.string().trim().toLowerCase().pipe(z.email());

export function parseEmail(v: unknown): { ok: true; email: string } | { ok: false; error: MsgKey } {
  const r = email.safeParse(typeof v === "string" ? v : "");
  return r.success ? { ok: true, email: r.data } : { ok: false, error: "errEmail" };
}

export function parseOtp(v: unknown): { ok: true; code: string } | { ok: false; error: MsgKey } {
  const code = typeof v === "string" ? v.replace(/\s/g, "") : "";
  // Supabase sends 6 digits by default; the project setting allows up to 10.
  return /^\d{6,10}$/.test(code) ? { ok: true, code } : { ok: false, error: "errCode" };
}

const profileFields = {
  displayName: z
    .string()
    .trim()
    .max(40)
    .transform((s) => s.replace(/[<>]/g, ""))
    .transform((s) => (s === "" ? null : s)),
  preferredLanguage: z.enum(["en", "hi"]),
  studyStage: z.enum(STUDY_STAGES),
  targetYear: z.coerce.number().int(),
};

export interface OnboardingInput {
  exam: ExamId;
  jeeGoal: JeeGoal;
  displayName: string | null;
  preferredLanguage: "en" | "hi";
  studyStage: (typeof STUDY_STAGES)[number];
  targetYear: number;
  targetScore: number | null;
  isMinor: boolean;
  parentEmail: string | null;
  parentName: string | null;
}

type Parsed<T> = { ok: true; data: T } | { ok: false; error: MsgKey };

function field(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
}

export function parseOnboarding(fd: FormData, studentEmail: string, now: Date): Parsed<OnboardingInput> {
  const base = z.object(profileFields).safeParse({
    displayName: field(fd, "displayName"),
    preferredLanguage: field(fd, "preferredLanguage"),
    studyStage: field(fd, "studyStage"),
    targetYear: field(fd, "targetYear"),
  });
  if (!base.success || !targetYearOptions(now).includes(base.data.targetYear)) return { ok: false, error: "errSave" };
  const age = field(fd, "age");
  if (age !== "adult" && age !== "minor") return { ok: false, error: "errAge" };
  if (field(fd, "privacy") !== "on") return { ok: false, error: "errPrivacy" };
  const isMinor = age === "minor";
  let parentEmail: string | null = null;
  let parentName: string | null = null;
  if (isMinor) {
    const pe = parseEmail(field(fd, "parentEmail"));
    if (!pe.ok || pe.email === studentEmail.trim().toLowerCase()) return { ok: false, error: "errParentEmail" };
    parentEmail = pe.email;
    const pn = field(fd, "parentName").trim().replace(/[<>]/g, "").slice(0, 60);
    parentName = pn === "" ? null : pn;
  }
  const choice = fromPrepChoice(field(fd, "exam"));
  // Optional target score (Goal Agent); a bad value is dropped, never blocks signing up.
  const target = parseTargetScore(fd.get("targetScore"), TARGET_RANGE[prepChoice(choice.exam, choice.jeeGoal)]);
  return { ok: true, data: { ...base.data, ...choice, isMinor, parentEmail, parentName, targetScore: target ?? null } };
}

export interface ProfileUpdateInput {
  exam: ExamId;
  jeeGoal: JeeGoal;
  displayName: string | null;
  preferredLanguage: "en" | "hi";
  studyStage: (typeof STUDY_STAGES)[number];
  targetYear: number;
}

export function parseProfileUpdate(fd: FormData, now: Date): Parsed<ProfileUpdateInput> {
  const r = z.object(profileFields).safeParse({
    displayName: field(fd, "displayName"),
    preferredLanguage: field(fd, "preferredLanguage"),
    studyStage: field(fd, "studyStage"),
    targetYear: field(fd, "targetYear"),
  });
  if (!r.success || !targetYearOptions(now).includes(r.data.targetYear)) return { ok: false, error: "errSave" };
  return { ok: true, data: { ...r.data, ...fromPrepChoice(field(fd, "exam")) } };
}

/** Only relative, same-site paths are allowed as post-login destinations (no open redirects). */
export function safeNextPath(v: unknown): string {
  return typeof v === "string" && /^\/(?!\/)[\w\-/]*$/.test(v) ? v : "/";
}
