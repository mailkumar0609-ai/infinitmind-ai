"use server";

import { redirect } from "next/navigation";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { createQuestionListTest } from "@/lib/tests/builder";
import { getSupabaseServer } from "@/lib/supabaseServer";

const QID = /^[A-Za-z0-9_\-]{1,80}$/;

/** A test of the questions found. The list comes from the browser, so the builder keeps only approved ones of that exam. */
export async function startFoundTest(fd: FormData): Promise<void> {
  const { user, profile } = await requireStudent("/search");
  const q = String(fd.get("q") ?? "").slice(0, 80);
  const back = (e: string) => redirect(`/search?q=${encodeURIComponent(q)}&e=${e}`);
  if (!(await getConsentState(profile)).tracking) redirect("/profile");
  const ids = String(fd.get("ids") ?? "").split(",").filter((x) => QID.test(x)).slice(0, 20);
  const wanted = String(fd.get("exam") ?? "");
  const exam = profile.exam === "neet" ? "neet" : wanted === "jee-advanced" ? "jee-advanced" : "jee-main";
  const out = await createQuestionListTest(user.id, ids, `Search: ${q.replace(/[<>]/g, "").slice(0, 40)}`, undefined, exam);
  if (!out.ok) return back(out.error);
  const db = await getSupabaseServer();
  const { data } = await db.from("attempts").insert({ test_id: out.testId, student_id: user.id }).select("id").single();
  redirect(data ? `/attempts/${data.id}` : "/tests");
}
