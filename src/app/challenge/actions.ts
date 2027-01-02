"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { createChallenge, getChallenge, joinChallenge } from "@/lib/challengeServer";

async function player(next: string) {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (!(await getConsentState(profile)).tracking) redirect("/profile");
  return { user, profile };
}

/** "Challenge a friend" after a round. */
export async function makeChallenge(fd: FormData): Promise<void> {
  const attemptId = String(fd.get("attempt") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) redirect("/journey");
  const { user } = await player("/journey");
  const code = await createChallenge(attemptId, user.id);
  redirect(code ? `/challenge/${code}` : `/journey/play/${attemptId}?e=1`);
}

export async function acceptChallenge(fd: FormData): Promise<void> {
  const code = String(fd.get("code") ?? "");
  const c = await getChallenge(code);
  if (!c) redirect("/journey");
  const { user, profile } = await player(`/challenge/${code}`);
  const out = await joinChallenge(c, { id: user.id, exam: profile.exam, lang: profile.preferredLanguage });
  if (out.ok) (await cookies()).delete("challenge");
  redirect(out.ok ? `/journey/play/${out.attemptId}` : `/challenge/${code}?e=${out.error}`);
}

/** "No thanks" on Today. */
export async function forgetChallenge(): Promise<void> {
  (await cookies()).delete("challenge");
  redirect("/today");
}
