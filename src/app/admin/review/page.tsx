import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listPending, type PendingDraft } from "@/lib/admin/generation";
import { highlight } from "@/lib/report";
import { Shell, Loading, buttonCls, dangerButtonCls, inputCls, linkCls } from "@/app/ui";
import { reviewAction } from "@/app/admin/actions";

export default function ReviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Review />
    </Suspense>
  );
}

async function Review() {
  await requireAdmin("/admin/review");
  const { drafts, pending, approved, rejected } = await listPending(20);
  return (
    <Shell title="Review generated questions" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {pending} held back · {approved} approved · {rejected} rejected. Questions that pass every automatic check go live by
        themselves; the ones here were held back by a check. You may approve one yourself if it is correct, has exactly one
        right option, and is answerable from the NCERT passage — or leave it; nothing here is required.
      </p>
      <Link href="/admin/generate" className={linkCls}>
        ← Generate more
      </Link>
      {drafts.length === 0 && <p className="text-sm">Nothing to review.</p>}
      <ol className="flex flex-col gap-6">
        {drafts.map((d) => (
          <DraftCard key={d.questionId} d={d} />
        ))}
      </ol>
    </Shell>
  );
}

function DraftCard({ d }: { d: PendingDraft }) {
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <p className="text-xs text-zinc-500">
        {d.ncertRef} · {d.style} · {d.model}
      </p>
      <p className="whitespace-pre-line font-medium">{d.stem}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {(["A", "B", "C", "D"] as const).map((l) => (
          <li
            key={l}
            className={`rounded border px-2 py-1 ${d.answer === l ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" : "border-transparent"}`}
          >
            ({l}) {d.options[l]}
          </li>
        ))}
      </ul>
      {d.warnings.length > 0 && (
        <ul className="rounded-md bg-amber-50 p-2 text-sm dark:bg-amber-950/40">
          {d.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      {d.explanation && <p className="text-sm">Explanation: {d.explanation}</p>}
      <details className="text-sm" open>
        <summary className="cursor-pointer text-xs font-medium text-emerald-800 dark:text-emerald-300">
          NCERT {d.passageHeading} — evidence highlighted
        </summary>
        <p className="mt-2 leading-relaxed">
          <Evidence passage={d.passage} evidence={d.evidence} />
        </p>
      </details>
      <form action={reviewAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="questionId" value={d.questionId} />
        <label className="flex flex-col gap-1 text-xs font-medium">
          Correct option
          <select name="key" defaultValue={d.answer ?? ""} className={inputCls}>
            {(["A", "B", "C", "D"] as const).map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col gap-1 text-xs font-medium">
          Note (optional)
          <input name="note" maxLength={500} className={inputCls} />
        </label>
        <button type="submit" name="decision" value="approved" className={buttonCls}>
          Approve
        </button>
        <button type="submit" name="decision" value="rejected" className={dangerButtonCls}>
          Reject
        </button>
      </form>
    </li>
  );
}

/** The passage with the evidence the model quoted marked, so the reviewer can check the grounding quickly. */
function Evidence({ passage, evidence }: { passage: string; evidence: string }) {
  const at = passage.toLowerCase().indexOf(evidence.toLowerCase().slice(0, 40));
  if (at < 0) {
    return (
      <>
        {highlight(passage, evidence).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
      </>
    );
  }
  const end = Math.min(passage.length, at + evidence.length);
  return (
    <>
      {passage.slice(0, at)}
      <mark className="rounded bg-amber-200 px-0.5 dark:bg-amber-700/60">{passage.slice(at, end)}</mark>
      {passage.slice(end)}
    </>
  );
}
