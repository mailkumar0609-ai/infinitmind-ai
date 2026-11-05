import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { Shell, Loading, inputCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { createClass, joinClass, leaveClass } from "./actions";

export const metadata = { title: "Classes | InfiniteMind AI" };

export default function ClassPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Classes />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";

async function Classes() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/class");
  const profile = await getProfile();
  const db = getSupabaseAdminServer();
  const [{ data: mine }, { data: joined }] = await Promise.all([
    db.from("classes").select("id, name, join_code").eq("owner_id", user.id).order("created_at"),
    db.from("class_members").select("class_id, classes(name)").eq("student_id", user.id),
  ]);
  return (
    <Shell title="Classes" lang={profile?.preferredLanguage ?? "en"}>
      <section className={card}>
        <h2 className="font-semibold">Join your teacher&apos;s class</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Your teacher sees only class totals (for example, which topics most of the class finds hard), never your own answers or marks, and nothing until 5
          students have joined. You can leave at any time.
        </p>
        <form action={joinClass} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Class code
            <input name="code" required maxLength={8} autoCapitalize="characters" autoComplete="off" className={`${inputCls} w-40 uppercase`} />
          </label>
          <button type="submit" className={secondaryButtonCls}>
            Join
          </button>
        </form>
        {(joined ?? []).map((j) => (
          <form key={j.class_id as string} action={leaveClass} className="flex items-center justify-between gap-2 text-sm">
            <span>{(j.classes as unknown as { name: string } | null)?.name}</span>
            <input type="hidden" name="classId" value={j.class_id as string} />
            <button type="submit" className={`${linkCls} min-h-11`}>
              Leave
            </button>
          </form>
        ))}
      </section>

      {profile?.isMinor === false && (
        <section className={card}>
          <h2 className="font-semibold">Teach a class</h2>
          <form action={createClass} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Class name
              <input name="name" required minLength={2} maxLength={60} className={`${inputCls} w-56`} />
            </label>
            <button type="submit" className={secondaryButtonCls}>
              Create class
            </button>
          </form>
          <ul className="flex flex-col gap-2 text-sm">
            {(mine ?? []).map((c) => (
              <li key={c.id as string} className="flex items-center justify-between gap-2">
                <Link href={`/class/${c.id}`} className={`${linkCls} min-h-11 inline-flex items-center`}>
                  {c.name as string}
                </Link>
                <span className="font-mono tabular-nums">{c.join_code as string}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
