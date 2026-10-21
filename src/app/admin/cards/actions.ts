"use server";

import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth/admin";
import { reviewCards } from "@/lib/admin/cards";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One submit reviews the whole page: ticked cards are rejected, all other cards shown are approved
 * (most auto cards are fine, so the reviewer only ticks the bad ones).
 */
export async function reviewCardsAction(fd: FormData): Promise<void> {
  const admin = await currentAdmin();
  if (!admin) return;
  const shown = fd.getAll("shown").map(String).filter((id) => UUID.test(id)).slice(0, 200);
  const bad = new Set(fd.getAll("reject").map(String));
  await reviewCards(
    admin.id,
    shown.filter((id) => !bad.has(id)),
    shown.filter((id) => bad.has(id)),
  );
  redirect("/admin/cards");
}
