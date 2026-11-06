import { getSessionUser } from "@/lib/auth/dal";
import { localRemindersFor } from "@/lib/agent/outreachServer";

/** The Android app asks for the signed-in student's on-phone reminders (next two days); nothing for anyone else. */
export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ reminders: [] }, { status: 401 });
  const reminders = await localRemindersFor(user.id).catch(() => []);
  return Response.json({ reminders }, { headers: { "Cache-Control": "no-store" } });
}
