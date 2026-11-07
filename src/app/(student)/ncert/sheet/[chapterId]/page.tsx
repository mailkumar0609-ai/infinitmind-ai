import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { pageAll } from "@/lib/db/pageAll";
import { MASTERY_COLUMNS, stateFromRow, type MasteryRow } from "@/lib/lines";
import { buildSheet, type SheetCard, type SheetLine } from "@/lib/agents/revisionSheet";
import { ncertExcerpt } from "@/lib/ncertText";
import { ncertTextMode } from "@/config/content";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, secondaryButtonCls, linkCls } from "@/app/ui";
import { PrintButton } from "./PrintButton";

/** A one-page personal revision sheet for a chapter (revisionSheet.ts): most-asked lines, your weak ones, quick recall. */
export default function SheetPage({ params }: { params: Promise<{ chapterId: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Sheet params={params} />
    </Suspense>
  );
}

async function Sheet({ params }: { params: Promise<{ chapterId: string }> }) {
  await connection();
  const { chapterId } = await params;
  if (!/^[a-z]{3}\d{2}-ch\d{2}$/.test(chapterId)) notFound();
  const { user, profile } = await requireStudent(`/ncert/sheet/${chapterId}`);
  const lang: Lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const { data: ch } = await db.from("chapters").select("name_en, name_hi").eq("id", chapterId).maybeSingle();
  if (!ch) notFound();
  const name = ((lang === "hi" && ch.name_hi) || ch.name_en) as string;
  type LineRow = { id: string; text: string; tier: SheetLine["tier"]; asked: number; last_asked: number | null; seq: number; section_id: string };
  const rows = await pageAll<LineRow>((f, tt) => db.from("ncert_lines").select("id, text, tier, asked, last_asked, seq, section_id").eq("chapter_id", chapterId).order("id").range(f, tt));
  const lines: SheetLine[] = rows.map((r) => ({ id: r.id, text: r.text, tier: r.tier, asked: r.asked, lastAsked: r.last_asked, seq: r.seq, sectionId: r.section_id }));
  const ids = lines.map((l) => l.id);
  const mastery: MasteryRow[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await db.from("line_mastery").select(MASTERY_COLUMNS).eq("student_id", user.id).in("line_id", ids.slice(i, i + 300));
    mastery.push(...((data ?? []) as unknown as MasteryRow[]));
  }
  const cards: SheetCard[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await db.from("line_cards").select("line_id, prompt, answer").eq("status", "approved").in("line_id", ids.slice(i, i + 300));
    cards.push(...(data ?? []).map((c) => ({ lineId: c.line_id as string, prompt: c.prompt as string, answer: c.answer as string })));
  }
  const s = buildSheet({ lines, states: new Map(mastery.map((m) => [m.line_id, stateFromRow(m)])), cards, now: new Date() });
  const mode = ncertTextMode();
  const txt = (x: string) => ncertExcerpt(x, mode, 45);
  const h = "text-base font-semibold text-brand-950 dark:text-white print:text-black";
  const box = "flex flex-col gap-2 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800 print:break-inside-avoid print:rounded-none print:border-zinc-400 print:p-2";

  return (
    <Shell nav title={tf(lang, "sheetTitle", { c: name })} lang={lang}>
      <style>{`@media print { nav, header, footer, .print\\:hidden { display: none !important; } body { background: white !important; } }`}</style>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <PrintButton label={t(lang, "sheetPrint")} className={secondaryButtonCls} />
        <Link href={`/ncert/read/${chapterId}`} className={linkCls}>
          {t(lang, "sheetBack")}
        </Link>
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400 print:text-black">{t(lang, "sheetIntro")}</p>

      <section className={box}>
        <h2 className={h}>{t(lang, "sheetTop")}</h2>
        {s.top.length === 0 ? (
          <p className="text-sm">{t(lang, "sheetTopNone")}</p>
        ) : (
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed">
            {s.top.map((l) => (
              <li key={l.id}>
                {txt(l.text)}{" "}
                <span className="text-xs text-zinc-500">
                  {l.asked > 0 ? tf(lang, "sheetAsked", { n: l.asked, y: l.lastAsked ?? "" }) : ""}
                  {l.known ? ` · ✓ ${t(lang, "sheetKnown")}` : ""}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className={box}>
        <h2 className={h}>{t(lang, "sheetWeak")}</h2>
        {s.weak.length === 0 ? (
          <p className="text-sm">{t(lang, "sheetWeakNone")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm leading-relaxed">
            {s.weak.map((l) => (
              <li key={l.id} className="flex gap-2">
                <span aria-hidden className="text-rose-600">●</span>
                <span>
                  {txt(l.text)} <span className="text-xs text-zinc-500">{l.wrongLast ? t(lang, "sheetWrongLast") : tf(lang, "sheetFading", { p: Math.round(l.recall * 100) })}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {s.cards.length > 0 && (
        <section className={box}>
          <h2 className={h}>{t(lang, "sheetCards")}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2 print:grid-cols-2">
            {s.cards.map((c) => (
              <div key={`${c.lineId}-${c.prompt}`} className="rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-800/60 print:bg-white">
                <dt className="font-medium">{c.prompt}</dt>
                <dd className="mt-1 text-zinc-700 dark:text-zinc-300 print:text-black">→ {c.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <p className="hidden text-xs print:block">InfiniteMind AI · {name} · NCERT text © NCERT</p>
    </Shell>
  );
}
