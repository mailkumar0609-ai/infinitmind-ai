"use server";

import { refresh } from "next/cache";
import { getSessionUser } from "@/lib/auth/dal";
import { decideAdjustment, messageCoordinator } from "@/lib/agent/coordinatorServer";
import { takeQuota } from "@/lib/rag/server";

/** Accept / decline a waiting change, or undo an active one (only the student's own; checked on the server). */
export async function decidePlanChange(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;
  const id = String(fd.get("id") ?? "");
  const action = String(fd.get("action") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id) || !["accept", "decline", "undo"].includes(action)) return;
  await decideAdjustment(user.id, id, action as "accept" | "decline" | "undo");
  refresh();
}

export interface TalkState {
  status: "idle" | "ok" | "off" | "busy" | "invalid" | "limit" | "plan";
}

/** The student tells the coordinator something; it may change the plan. Uses the daily AI agent limit. */
export async function talkToCoordinator(_prev: TalkState, fd: FormData): Promise<TalkState> {
  const user = await getSessionUser();
  if (!user) return { status: "invalid" };
  const text = String(fd.get("text") ?? "");
  if (text.trim().length < 3 || text.length > 500) return { status: "invalid" };
  const quota = await takeQuota(user.id, "agent");
  if (!quota.ok) return { status: quota.status };
  const r = await messageCoordinator(user.id, text);
  refresh();
  return { status: r.status };
}
