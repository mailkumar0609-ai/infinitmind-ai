"use server";

import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { checkCard, type CardCheck } from "@/lib/lines/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Check a line card. Only for students whose progress may be tracked (the result updates line mastery). */
export async function checkCardAction(cardId: string, answer: string): Promise<CardCheck | null> {
  if (!UUID.test(cardId) || typeof answer !== "string") return null;
  const user = await getSessionUser();
  const profile = await getProfile();
  if (!user || !profile?.onboarded || !(await getConsentState(profile)).tracking) return null;
  return checkCard(user.id, cardId, answer);
}
