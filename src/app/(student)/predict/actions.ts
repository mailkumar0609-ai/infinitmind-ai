"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { readResult } from "@/lib/realResults";
import { getSupabaseServer } from "@/lib/supabaseServer";

const today = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

export async function saveRealResult(fd: FormData): Promise<void> {
  const { user, profile } = await requireStudent("/predict");
  const r = readResult(String(fd.get("exam") ?? ""), String(fd.get("date") ?? ""), String(fd.get("score") ?? ""), today());
  if (!r || !(await getConsentState(profile)).tracking) redirect("/predict?r=bad#real");
  const { error } = await (await getSupabaseServer()).from("real_results").upsert({ ...r, student_id: user.id }, { onConflict: "student_id,exam,exam_date" });
  if (error) redirect("/predict?r=bad#real");
  revalidatePath("/predict");
  redirect("/predict#real");
}

export async function deleteRealResult(fd: FormData): Promise<void> {
  const { user } = await requireStudent("/predict");
  await (await getSupabaseServer()).from("real_results").delete().eq("student_id", user.id).eq("exam", String(fd.get("exam") ?? "")).eq("exam_date", String(fd.get("date") ?? ""));
  revalidatePath("/predict");
}
