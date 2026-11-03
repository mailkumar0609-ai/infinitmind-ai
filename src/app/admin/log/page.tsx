import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { logAdminVisit } from "@/lib/admin/accessLog";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { Shell, Loading } from "@/app/ui";

export default function LogPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Log />
    </Suspense>
  );
}

const th = "border-b border-zinc-200 py-1.5 pr-4 text-left text-xs font-semibold text-zinc-600 dark:border-zinc-700 dark:text-zinc-400";
const td = "border-b border-zinc-100 py-1.5 pr-4 text-sm dark:border-zinc-800";

async function Log() {
  const admin = await requireAdmin("/admin/log");
  await logAdminVisit(admin.email ?? "unknown", "/admin/log");
  const { data, error } = await getSupabaseAdminServer()
    .from("admin_access_log")
    .select("at, admin_email, path")
    .order("at", { ascending: false })
    .limit(200);
  const rows = data ?? [];
  return (
    <Shell title="Admin visit log" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Every visit to an admin page that shows student data: who, when and which page. Latest 200.
        {error && <span className="text-red-700 dark:text-red-400"> Could not load the log.</span>}
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">No visits recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse">
            <thead>
              <tr>
                {["Time (IST)", "Admin", "Page"].map((h) => (
                  <th key={h} className={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className={`${td} tabular-nums`}>
                    {new Date(r.at as string).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </td>
                  <td className={td}>{r.admin_email as string}</td>
                  <td className={`${td} font-mono text-xs`}>{r.path as string}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
