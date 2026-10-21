import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { flaggedApprovedCards, listDraftCards, sampleCheckedDrafts, type DraftCard } from "@/lib/admin/cards";
import { Shell, Loading, linkCls } from "@/app/ui";
import { approveCheckedAction, rejectFlaggedAction, reviewCardsAction } from "./actions";
import { SubmitButton } from "./SubmitButton";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function AdminCardsPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <AdminCards searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminCards({ searchParams }: { searchParams: SP }) {
  await requireAdmin("/admin/cards");
  const sp = await searchParams;
  const saved = typeof sp.approved === "string" ? { a: Number(sp.approved) || 0, r: Number(sp.rejected) || 0 } : null;
  const bulk = typeof sp.bulk === "string" ? Number(sp.bulk) || 0 : null;
  const unapproved = typeof sp.unapproved === "string" ? Number(sp.unapproved) || 0 : null;
  const [{ cards, counts }, sample, flagged] = await Promise.all([listDraftCards(50), sampleCheckedDrafts(10), flaggedApprovedCards()]);
  return (
    <Shell title="Review NCERT line cards" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {counts.draft} waiting · {counts.approved} approved · {counts.rejected} rejected. Each card is an exact NCERT line with one
        word blanked. <strong>Tick only the bad cards</strong> (blank is not a key term, the sentence is garbled, or the answer is
        ambiguous) and press the button: ticked cards are rejected, all others on this page are approved.
      </p>
      {saved && (
        <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          ✓ Saved: {saved.a} approved, {saved.r} rejected. Here are the next cards.
        </p>
      )}
      {bulk !== null && <Saved text={`✓ Approved ${bulk} checked cards. Students can now revise them.`} />}
      {unapproved !== null && <Saved text={`✓ Rejected ${unapproved} flagged cards. Students will no longer see them.`} />}

      {counts.draftChecked > 0 && (
        <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
          <h2 className="font-semibold">Approve all {counts.draftChecked} checked cards</h2>
          <p className="text-sm">
            Claude (an AI, not a teacher) read every one of these: the sentence is clean, the blank is a key NEET term and the
            answer follows from the sentence. Weaker cards were left out and some blanks were moved to a better word. The
            decision is still yours. Here are 10 of them at random; reload the page to see others.
          </p>
          <CardList cards={sample} />
          <form action={approveCheckedAction} className="flex flex-col gap-2">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="mt-1" />I have looked at the sample and approve all {counts.draftChecked} checked cards.
            </label>
            <SubmitButton label={`Approve ${counts.draftChecked} checked cards`} />
          </form>
        </section>
      )}

      {flagged.length > 0 && (
        <section className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900 dark:bg-amber-950/20">
          <h2 className="font-semibold">{flagged.length} approved cards the check flagged</h2>
          <p className="text-sm">These are live for students now. The reason is under each card. Rejecting them hides them from students.</p>
          <form action={rejectFlaggedAction} className="flex flex-col gap-3">
            {flagged.map((c) => (
              <input key={c.id} type="hidden" name="flagged" value={c.id} />
            ))}
            <CardList cards={flagged} />
            <SubmitButton label={`Reject these ${flagged.length} cards`} danger />
          </form>
        </section>
      )}

      <h2 className="font-semibold">Review one page at a time</h2>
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
                    <CheckTag card={c} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <SubmitButton />
        </form>
      )}
      <Link href="/admin/review" className={linkCls}>
        Review generated questions →
      </Link>
    </Shell>
  );
}

function Saved({ text }: { text: string }) {
  return (
    <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
      {text}
    </p>
  );
}

function CheckTag({ card }: { card: DraftCard }) {
  if (card.checkOk === null) return <span> · not checked</span>;
  if (card.checkOk) return <span className="text-emerald-700 dark:text-emerald-400"> · passed check{card.checkNote ? ` (${card.checkNote})` : ""}</span>;
  return <span className="text-amber-700 dark:text-amber-400"> · flagged: {card.checkNote}</span>;
}

function CardList({ cards }: { cards: DraftCard[] }) {
  return (
    <ol className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
      {cards.map((c) => (
        <li key={c.id} className="flex flex-col gap-0.5 py-2">
          <p>
            {c.prompt} <span className="font-semibold text-emerald-700 dark:text-emerald-400">→ {c.answer}</span>
          </p>
          <p className="text-xs text-zinc-500">
            {c.tier} · {c.chapterId}
            <CheckTag card={c} />
          </p>
        </li>
      ))}
    </ol>
  );
}
