import { Suspense } from "react";
import { closeLink, makeLink, markHandled } from "./actions";
import { SUBJECT_IDS_FOR_TEACHERS } from "@/lib/teacherSubjects";
import { requireAdmin } from "@/lib/auth/admin";
import { teacherOverview } from "@/lib/teacherServer";
import { siteUrl } from "@/lib/publicTopics";
import { Loading, Shell, buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";

export default function TeachersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Teachers />
    </Suspense>
  );
}

async function Teachers() {
  await requireAdmin("/admin/teachers");
  const o = await teacherOverview();
  const name = new Map(o.links.map((l) => [l.code, l.teacher_name]));
  return (
    <Shell title="Teachers who check our content" lang="en" wide>
      <p className="text-sm">
        Checked and found right: {o.ok} of {o.live} explanations, {o.notesOk} of {o.notes} JEE chapter notes. Until this is done, never say that teachers checked the content.
      </p>
      <form action={makeLink} className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="font-semibold">New private link</h2>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Teacher&apos;s name
          <input name="name" required minLength={2} maxLength={80} className={inputCls} />
        </label>
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="mb-1 font-medium">Subjects</legend>
          {SUBJECT_IDS_FOR_TEACHERS.map((s) => (
            <label key={s} className="flex min-h-11 items-center gap-2 capitalize">
              <input type="checkbox" name="subject" value={s} className="h-4 w-4" /> {s}
            </label>
          ))}
        </fieldset>
        <button className={`${buttonCls} self-start`}>Make the link</button>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">Works for 60 days without an account. The teacher sees questions and our texts, never anything about a student.</p>
      </form>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Mistakes found ({o.open.length})</h2>
        {o.open.map((r) => (
          <div key={`${r.kind}${r.ref_id}${r.code}`} className="flex flex-col gap-2 rounded-xl border border-amber-300 p-3 text-sm dark:border-amber-800">
            <p className="font-medium [overflow-wrap:anywhere]">{r.kind} {r.ref_id}, {name.get(r.code) ?? "teacher"}</p>
            <p className="whitespace-pre-line">{r.note}</p>
            <form action={markHandled}>
              <input type="hidden" name="kind" value={r.kind} />
              <input type="hidden" name="id" value={r.ref_id} />
              <input type="hidden" name="code" value={r.code} />
              <button className={secondaryButtonCls}>Corrected</button>
            </form>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Links</h2>
        {o.links.map((l) => (
          <div key={l.code} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <p className="font-medium">{l.teacher_name}: {(l.subject_ids as string[]).join(", ")} · {o.reviews.filter((r) => r.code === l.code).length} checked</p>
            {l.closed_at || new Date(l.expires_at) < new Date() ? <p>Closed</p> : (
              <>
                <p className="select-all rounded bg-zinc-100 p-2 [overflow-wrap:anywhere] dark:bg-zinc-800">{`${siteUrl()}/teacher/${l.code}`}</p>
                <form action={closeLink}>
                  <input type="hidden" name="code" value={l.code} />
                  <button className={secondaryButtonCls}>Close this link</button>
                </form>
              </>
            )}
          </div>
        ))}
      </section>
    </Shell>
  );
}
