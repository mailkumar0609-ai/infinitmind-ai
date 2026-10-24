"use server";

import { SECTION_ID_RE } from "@/config/neetPattern";
import { revalidatePath } from "next/cache";
import { currentAdmin } from "@/lib/auth/admin";
import { generateDrafts, reviewDraft, type GenerateOutcome } from "@/lib/admin/generation";
import { GENERATOR_STYLES, MAX_PER_REQUEST, type DifficultyLevel, type GeneratorStyle } from "@/lib/agents/generator";
import type { OptionLabel } from "@/lib/types";

const SECTION_ID = SECTION_ID_RE;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;

export interface GenerateState extends GenerateOutcome {
  ran: boolean;
}

export async function generateAction(_prev: GenerateState, fd: FormData): Promise<GenerateState> {
  const admin = await currentAdmin();
  if (!admin) return { ran: true, created: 0, autoApproved: 0, rejected: [], error: "Not allowed." };
  const sectionId = String(fd.get("section") ?? "");
  const style = String(fd.get("style") ?? "direct") as GeneratorStyle;
  const difficulty = String(fd.get("difficulty") ?? "medium") as DifficultyLevel;
  const count = Number(fd.get("count") ?? 3);
  if (!SECTION_ID.test(sectionId)) return { ran: true, created: 0, autoApproved: 0, rejected: [], error: "Pick a section." };
  if (!GENERATOR_STYLES.includes(style) || !["easy", "medium", "hard"].includes(difficulty)) {
    return { ran: true, created: 0, autoApproved: 0, rejected: [], error: "Bad style or difficulty." };
  }
  if (!Number.isInteger(count) || count < 1 || count > MAX_PER_REQUEST) {
    return { ran: true, created: 0, autoApproved: 0, rejected: [], error: `Count must be 1–${MAX_PER_REQUEST}.` };
  }
  const out = await generateDrafts(admin.id, sectionId, style, difficulty, count);
  revalidatePath("/admin/review");
  return { ran: true, ...out };
}

export async function reviewAction(fd: FormData): Promise<void> {
  const admin = await currentAdmin();
  if (!admin) return;
  const questionId = String(fd.get("questionId") ?? "");
  const decision = fd.get("decision") === "approved" ? "approved" : "rejected";
  const keyRaw = String(fd.get("key") ?? "");
  const key = (["A", "B", "C", "D"] as const).includes(keyRaw as OptionLabel) ? (keyRaw as OptionLabel) : null;
  if (!QID.test(questionId)) return;
  if (decision === "approved" && !key) return; // an approved question must have a key the reviewer confirmed
  await reviewDraft(admin.id, questionId, decision, key, String(fd.get("note") ?? ""));
  revalidatePath("/admin/review");
}
