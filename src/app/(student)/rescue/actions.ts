"use server";

import { redirect } from "next/navigation";
import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { RESCUE_KINDS, type RescueKind } from "@/lib/rescue";
import { startRescueRound } from "@/lib/rescueServer";

export async function playRescue(fd: FormData): Promise<void> {
  const kind = String(fd.get("kind") ?? "") as RescueKind;
  if (!RESCUE_KINDS.includes(kind)) redirect("/rescue");
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/rescue");
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (!(await getConsentState(profile)).tracking) redirect("/profile");
  const out = await startRescueRound({ id: user.id, exam: profile.exam, lang: profile.preferredLanguage }, kind);
  redirect(out.ok ? `/journey/play/${out.attemptId}` : `/rescue?e=${out.error}`);
}
