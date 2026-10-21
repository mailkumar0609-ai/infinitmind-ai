"use server";

import { decideConsent } from "@/lib/auth/consentRequests";
import type { ConsentStatus } from "@/lib/consent";
import type { MsgKey } from "@/lib/i18n";

export interface DecideState {
  status: ConsentStatus | null;
  error: MsgKey | null;
}

/** Parent's decision. No student session here: the unguessable token in the link is the authorisation. */
export async function decide(_prev: DecideState, fd: FormData): Promise<DecideState> {
  const token = String(fd.get("token") ?? "");
  const decision = fd.get("decision");
  if (decision !== "granted" && decision !== "declined" && decision !== "withdrawn") return { status: null, error: "errSave" };
  if (decision === "granted" && fd.get("declare") !== "on") return { status: null, error: "errDeclare" };
  const status = await decideConsent(token, decision);
  if (!status) return { status: null, error: "parentLinkInvalid" };
  return { status, error: null };
}
