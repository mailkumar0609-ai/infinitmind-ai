import { getSessionUser } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { makeLimiter } from "@/lib/rateLimit";

/**
 * Right to access (DPDP Act): the signed-in student downloads everything we hold about them as one JSON file.
 * Reads go through the student's own session, so row level security returns only their rows. No payment secrets,
 * no other student's data. At most 3 downloads per 10 minutes per student (per server instance).
 */
const limiter = makeLimiter(3, 10 * 60_000);

const OWN_ROWS: { table: string; column: string }[] = [
  { table: "profiles", column: "id" },
  { table: "attempts", column: "student_id" },
  { table: "concept_mastery", column: "student_id" },
  { table: "line_mastery", column: "student_id" },
  { table: "mock_results", column: "student_id" },
  { table: "daily_missions", column: "student_id" },
  { table: "doubt_followups", column: "student_id" },
  { table: "class_sessions", column: "student_id" },
  { table: "payments", column: "student_id" },
  { table: "challenges", column: "created_by" },
  { table: "challenge_players", column: "student_id" },
  { table: "score_predictions", column: "student_id" },
  { table: "real_results", column: "student_id" },
  { table: "parental_consents", column: "student_id" },
  { table: "consent_events", column: "student_id" },
];

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  if (!limiter.take(user.id)) return new Response("Too many downloads, try again in a few minutes", { status: 429, headers: { "Retry-After": "600" } });
  const supabase = await getSupabaseServer();
  const data: Record<string, unknown> = {};
  for (const { table, column } of OWN_ROWS) {
    const { data: rows, error } = await supabase.from(table).select("*").eq(column, user.id).limit(20000);
    data[table] = error ? { error: "could not be read" } : rows;
  }
  const attemptIds = ((data.attempts as { id: string }[] | undefined) ?? []).map((a) => a.id);
  if (attemptIds.length) {
    const { data: rows, error } = await supabase.from("responses").select("*").in("attempt_id", attemptIds.slice(0, 500)).limit(50000);
    data.responses = error ? { error: "could not be read" } : rows;
  }
  const body = JSON.stringify({ exportedAt: new Date().toISOString(), studentId: user.id, data }, null, 1);
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="infinitemind-my-data.json"', "Cache-Control": "no-store" },
  });
}
