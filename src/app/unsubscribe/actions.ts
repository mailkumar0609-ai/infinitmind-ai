"use server";

import { redirect } from "next/navigation";
import { verifyUnsubscribe, type UnsubscribeKind } from "@/lib/notify";
import { unsubscribe } from "@/lib/agent/notifications";

/** Confirmed on the page (a button), so link scanners in mail apps cannot unsubscribe people by opening the link. */
export async function confirmUnsubscribe(fd: FormData): Promise<void> {
  const kind = fd.get("k") === "parent" ? "parent" : ("student" as UnsubscribeKind);
  const id = String(fd.get("id") ?? "");
  const sig = String(fd.get("s") ?? "");
  const lang = fd.get("lang") === "hi" ? "hi" : "en";
  const ok = /^[0-9a-f-]{36}$/i.test(id) && verifyUnsubscribe(kind, id, sig) && (await unsubscribe(kind, id));
  redirect(`/unsubscribe?done=${ok ? "1" : "0"}&lang=${lang}`);
}
