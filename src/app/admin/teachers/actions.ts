"use server";

import { revalidatePath } from "next/cache";
import { currentAdmin } from "@/lib/auth/admin";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { createTeacherLink } from "@/lib/teacherServer";
import { SUBJECT_IDS_FOR_TEACHERS } from "@/lib/teacherSubjects";

export async function makeLink(fd: FormData): Promise<void> {
  const admin = await currentAdmin();
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  const subjects = fd.getAll("subject").map(String).filter((s) => SUBJECT_IDS_FOR_TEACHERS.includes(s));
  if (!admin || name.length < 2 || !subjects.length) return;
  await createTeacherLink(name, subjects, admin.id);
  revalidatePath("/admin/teachers");
}

export async function closeLink(fd: FormData): Promise<void> {
  if (!(await currentAdmin())) return;
  await getSupabaseAdminServer().from("teacher_links").update({ closed_at: new Date().toISOString() }).eq("code", String(fd.get("code") ?? ""));
  revalidatePath("/admin/teachers");
}

export async function markHandled(fd: FormData): Promise<void> {
  if (!(await currentAdmin())) return;
  await getSupabaseAdminServer().from("teacher_reviews").update({ handled_at: new Date().toISOString() }).eq("kind", String(fd.get("kind") ?? "")).eq("ref_id", String(fd.get("id") ?? "")).eq("code", String(fd.get("code") ?? ""));
  revalidatePath("/admin/teachers");
}
