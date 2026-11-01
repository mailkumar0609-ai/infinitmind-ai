import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

export interface ActiveStudent {
  name: string;
  email: string;
  studyStage: string;
  daysActive: number;
  lastActive: string;
}

/**
 * Adult students active in the last 7 days (a test started or an AI call made on that day).
 * Only profiles with is_minor = false are included; minors and unknown status never appear.
 */
export async function activeAdultStudents(now = new Date()): Promise<ActiveStudent[]> {
  const db = getSupabaseAdminServer();
  const day7 = new Date(now.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const [ai, attempts] = await Promise.all([
    db.from("ai_usage").select("student_id, day").gte("day", day7).limit(20000),
    db.from("attempts").select("student_id, started_at").gt("started_at", since).limit(20000),
  ]);

  const days = new Map<string, Set<string>>();
  const add = (id: string, d: string) => {
    const set = days.get(id) ?? new Set<string>();
    set.add(d);
    days.set(id, set);
  };
  for (const r of ai.data ?? []) add(r.student_id, r.day);
  for (const a of attempts.data ?? []) add(a.student_id, a.started_at.slice(0, 10));
  if (days.size === 0) return [];

  const ids = [...days.keys()];
  const profiles = await db.from("profiles").select("id, display_name, study_stage, is_minor").in("id", ids).eq("is_minor", false);
  const adults = new Map((profiles.data ?? []).map((p) => [p.id, p]));

  const emails = new Map<string, string>();
  for (let page = 1; page <= 50; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) if (adults.has(u.id)) emails.set(u.id, u.email ?? "");
    if ((data?.users ?? []).length < 1000) break;
  }

  return ids
    .filter((id) => adults.has(id))
    .map((id) => {
      const set = days.get(id)!;
      const sorted = [...set].sort();
      const p = adults.get(id)!;
      return {
        name: p.display_name ?? "",
        email: emails.get(id) ?? "",
        studyStage: p.study_stage ?? "not set",
        daysActive: set.size,
        lastActive: sorted[sorted.length - 1],
      };
    })
    .sort((a, b) => b.daysActive - a.daysActive || b.lastActive.localeCompare(a.lastActive));
}
