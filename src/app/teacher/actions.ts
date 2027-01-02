"use server";

import { redirect } from "next/navigation";
import { saveReview, teacherLink } from "@/lib/teacherServer";

export async function judge(fd: FormData): Promise<void> {
  const code = String(fd.get("code") ?? "");
  const link = await teacherLink(code);
  if (!link) redirect("/");
  const verdict = fd.get("verdict") === "ok" ? "ok" : "problem";
  const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
  const kind = fd.get("kind") === "note" ? "note" : "explanation";
  // a mistake without a word about it helps nobody
  if (verdict === "problem" && note.length < 5) redirect(`/teacher/${code}?e=note`);
  const ok = await saveReview(link, { kind, id: String(fd.get("id") ?? "").slice(0, 120), hash: String(fd.get("hash") ?? "").slice(0, 40), verdict, note });
  redirect(`/teacher/${code}${ok ? "" : "?e=save"}`);
}
