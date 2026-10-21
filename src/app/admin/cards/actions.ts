"use server";

import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth/admin";
import { approveCheckedDrafts, rejectFlaggedApproved, reviewCards } from "@/lib/admin/cards";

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
  const approve = shown.filter((id) => !bad.has(id));
  const reject = shown.filter((id) => bad.has(id));
  await reviewCards(admin.id, approve, reject);
  redirect(`/admin/cards?approved=${approve.length}&rejected=${reject.length}`);
}

/** Approve every draft that passed the pre-check. The admin must tick the confirmation box first. */
export async function approveCheckedAction(fd: FormData): Promise<void> {
  const admin = await currentAdmin();
  if (!admin || fd.get("confirm") !== "yes") return;
  const n = await approveCheckedDrafts(admin.id);
  redirect(`/admin/cards?bulk=${n}`);
}

/** Reject the approved cards the pre-check flagged (the ones listed on the page). */
export async function rejectFlaggedAction(fd: FormData): Promise<void> {
  const admin = await currentAdmin();
  if (!admin) return;
  const ids = fd.getAll("flagged").map(String).filter((id) => UUID.test(id)).slice(0, 200);
  const n = await rejectFlaggedApproved(admin.id, ids);
  redirect(`/admin/cards?unapproved=${n}`);
}
