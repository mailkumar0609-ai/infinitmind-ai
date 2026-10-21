import { sendParentReports } from "@/lib/agent/notifications";

/** Sunday 18:30 IST (vercel.json): weekly progress email to parents who gave consent. Protected by CRON_SECRET. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const counts = await sendParentReports();
  return Response.json({ ok: true, ...counts }, { headers: { "Cache-Control": "no-store" } });
}
