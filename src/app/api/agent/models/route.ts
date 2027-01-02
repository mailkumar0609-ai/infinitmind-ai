import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/** Which Google models this key may use on the free tier, and whether each answers now. Names and status only. NUDGE_SECRET (or CRON_SECRET) as a Bearer token. */
export async function POST(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  if (![process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`)) return new Response("Unauthorized", { status: 401 });
  const headers = { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY?.trim() ?? "" };
  const base = "https://generativelanguage.googleapis.com/v1beta/";
  const list = (await (await fetch(`${base}models?pageSize=200`, { headers })).json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  const names = (list.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent") && !/image|tts|audio|live|robot|computer|embed|veo|lyria/i.test(m.name)).map((m) => m.name);
  const out = await runJob("models", async () => ({ models: await Promise.all(
    names.map(async (name) => {
      const t = Date.now();
      try {
        const r = await fetch(`${base}${name}:generateContent`, { method: "POST", headers, signal: AbortSignal.timeout(30_000), body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "A body of mass 2 kg moves with 3 m/s. Kinetic energy? Number only." }] }], generationConfig: { maxOutputTokens: 2000 } }) });
        const text = await r.text();
        const quota = [...text.matchAll(/limit: (\d+), model: ([\w.-]+)|"quotaId": "([^"]+)"|"quotaValue": "(\d+)"/g)].map((m) => m[0]).slice(0, 4);
        return { name: name.replace("models/", ""), status: r.status, ms: Date.now() - t, nine: /\b9\b/.test(text), quota };
      } catch (e) {
        return { name, status: 0, ms: Date.now() - t, why: (e as Error).name };
      }
    }),
  ) }));
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
