import { markOpened } from "@/lib/agent/outreachServer";

/** A reminder was opened (the service worker or the page sends its id). Only an unguessable id is accepted; no data back. */
export async function POST(request: Request): Promise<Response> {
  const id = (await request.text()).trim().slice(0, 40);
  await markOpened(id).catch(() => {});
  return new Response(null, { status: 204 });
}
