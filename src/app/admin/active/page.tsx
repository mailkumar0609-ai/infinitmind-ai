import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { logAdminVisit } from "@/lib/admin/accessLog";
import { activeAdultStudents } from "@/lib/admin/activeStudents";
import { Shell, Loading } from "@/app/ui";

export default function ActivePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Active />
    </Suspense>
  );
}

const th = "border-b border-zinc-200 py-1.5 pr-4 text-left text-xs font-semibold text-zinc-600 dark:border-zinc-700 dark:text-zinc-400";
const td = "border-b border-zinc-100 py-1.5 pr-4 text-sm dark:border-zinc-800";

async function Active() {
  const admin = await requireAdmin("/admin/active");
  await logAdminVisit(admin.email ?? "unknown", "/admin/active");
  const rows = await activeAdultStudents();
  return (
    <Shell title="Active adult students, last 7 days" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Students aged 18 or over who started a test or used AI in the last 7 days. Minors are never shown. {rows.length} student{rows.length === 1 ? "" : "s"}.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr>
              {["Name", "Email", "Stage", "Days active (of 7)", "Last active (UTC)"].map((h) => (
                <th key={h} className={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.email || r.name}>
                <td className={td}>{r.name || "-"}</td>
                <td className={td}>{r.email || "-"}</td>
                <td className={td}>{r.studyStage}</td>
                <td className={`${td} tabular-nums`}>{r.daysActive}</td>
                <td className={`${td} tabular-nums`}>{r.lastActive}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
