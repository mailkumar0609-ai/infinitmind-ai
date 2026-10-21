import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { listDraftCards } from "@/lib/admin/cards";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";
import { reviewCardsAction } from "./actions";

export default function AdminCardsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminCards />
    </Suspense>
  );
}

async function AdminCards() {
  await requireAdmin("/admin/cards");
  const { cards, counts } = await listDraftCards(50);
  return (
    <Shell title="Review NCERT line cards" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {counts.draft} waiting · {counts.approved} approved · {counts.rejected} rejected. Each card is an exact NCERT line with one
        word blanked. <strong>Tick only the bad cards</strong> (blank is not a key term, the sentence is garbled, or the answer is
        ambiguous) and press the button: ticked cards are rejected, all others on this page are approved.
      </p>
      {cards.length === 0 ? (
        <p className="text-sm">Nothing to review.</p>
      ) : (
        <form action={reviewCardsAction} className="flex flex-col gap-3">
          <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {cards.map((c) => (
              <li key={c.id} className="flex gap-3 py-2 text-sm">
                <input type="hidden" name="shown" value={c.id} />
                <input type="checkbox" name="reject" value={c.id} className="mt-1" aria-label="Reject this card" />
                <div className="flex flex-col gap-0.5">
                  <p>
                    {c.prompt} <span className="font-semibold text-emerald-700 dark:text-emerald-400">→ {c.answer}</span>
                  </p>
                  <p className="text-xs text-zinc-500">
                    {c.tier} · {c.chapterId}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <button type="submit" className={`${buttonCls} self-start`}>
            Approve this page (reject the ticked ones)
          </button>
        </form>
      )}
      <Link href="/admin/review" className={linkCls}>
        Review generated questions →
      </Link>
    </Shell>
  );
}
