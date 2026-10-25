"use server";

import { decideConsent } from "@/lib/auth/consentRequests";
import { adultBirthYear, isParentRelation, type ConsentStatus } from "@/lib/consent";
import type { MsgKey } from "@/lib/i18n";

export interface DecideState {
  status: ConsentStatus | null;
  error: MsgKey | null;
}

/**
 * Parent's decision. No student session here: the unguessable token in the link is the authorisation.
 * Agreeing needs the declaration (parent or guardian, an adult by declared year of birth); the database checks it
 * again and records it with the privacy notice version (migration 0025).
 */
export async function decide(_prev: DecideState, fd: FormData): Promise<DecideState> {
  const token = String(fd.get("token") ?? "");
  const decision = fd.get("decision");
  if (decision !== "granted" && decision !== "declined" && decision !== "withdrawn") return { status: null, error: "errSave" };
  let declaration = null;
  if (decision === "granted") {
    if (fd.get("declare") !== "on") return { status: null, error: "errDeclare" };
    const relation = fd.get("relation");
    if (!isParentRelation(relation)) return { status: null, error: "errParentRelation" };
    const birthYear = adultBirthYear(fd.get("birth_year"), new Date());
    if (birthYear === null) return { status: null, error: "errParentAge" };
    declaration = { relation, birthYear };
  }
  const status = await decideConsent(token, decision, declaration);
  if (!status) return { status: null, error: "parentLinkInvalid" };
  return { status, error: null };
}
