import { Suspense } from "react";
import Link from "next/link";
import { after, connection } from "next/server";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { pageAll } from "@/lib/db/pageAll";
import { MASTERY_COLUMNS, stateFromRow, type MasteryRow } from "@/lib/lines";
import { buildSheet, type SheetCard, type SheetLine } from "@/lib/agents/revisionSheet";
import { approvedSheet, chapterYearly, generateSheet } from "@/lib/agent/sheetServer";
import { startSheetTest } from "@/app/(student)/tests/actions";
import { ncertExcerpt } from "@/lib/ncertText";
import { ncertTextMode } from "@/config/content";
import { groupOf, type SubjectId } from "@/config/neetPattern";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, secondaryButtonCls } from "@/app/ui";
import { PrintButton } from "./PrintButton";
import { SheetView, type SheetFigure } from "./SheetView";
import { cachedHindi, translateItems } from "@/lib/agent/translateServer";
import figuresByChapter from "../../../../../../data/processed/ncert_figures.json";

/**
 * A chapter's revision sheet: the AI part (checked, shared: sheetWriter.ts) + the student's own part (revisionSheet.ts:
 * most-asked lines they know, weak lines, recall cards) + a 5-question self-test. Printable as a PDF.
 */
export default function SheetPage({ params, searchParams }: { params: Promise<{ chapterId: string }>; searchParams: Promise<{ e?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Sheet params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Sheet({ params, searchParams }: { params: Promise<{ chapterId: string }>; searchParams: Promise<{ e?: string }> }) {
  await connection();
  const { chapterId } = await params;
  if (!/^[a-z]{3}\d{2}-ch\d{2}$/.test(chapterId)) notFound();
  const { e } = await searchParams;
  const { user, profile } = await requireStudent(`/ncert/sheet/${chapterId}`);
  const lang: Lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const { data: ch } = await db.from("chapters").select("name_en, name_hi, subject_id").eq("id", chapterId).maybeSingle();
  if (!ch) notFound();
  const name = ((lang === "hi" && ch.name_hi) || ch.name_en) as string;
  type LineRow = { id: string; text: string; tier: SheetLine["tier"]; asked: number; last_asked: number | null; seq: number; section_id: string };
  const rows = await pageAll<LineRow>((f, tt) => db.from("ncert_lines").select("id, text, tier, asked, last_asked, seq, section_id").eq("chapter_id", chapterId).order("id").range(f, tt));
  const lines: SheetLine[] = rows.map((r) => ({ id: r.id, text: r.text, tier: r.tier, asked: r.asked, lastAsked: r.last_asked, seq: r.seq, sectionId: r.section_id }));
  const ids = lines.map((l) => l.id);
  const mastery: MasteryRow[] = [];
  const cards: SheetCard[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const part = ids.slice(i, i + 300);
    const [{ data: m }, { data: c }] = await Promise.all([
      db.from("line_mastery").select(MASTERY_COLUMNS).eq("student_id", user.id).in("line_id", part),
      db.from("line_cards").select("line_id, prompt, answer").eq("status", "approved").in("line_id", part),
    ]);
    mastery.push(...((m ?? []) as unknown as MasteryRow[]));
    cards.push(...(c ?? []).map((x) => ({ lineId: x.line_id as string, prompt: x.prompt as string, answer: x.answer as string })));
  }
  // NCERT figures of this chapter (cut from the book for the reader): a line that refers to one shows it
  const chapterFigs = ((figuresByChapter as Record<string, Record<string, { caption: string; w: number; h: number }>>)[chapterId] ?? {}) as Record<string, { caption: string; w: number; h: number }>;
  const figOf = (n: string): SheetFigure => ({ src: `/ncert-fig/${chapterId}/${n}.webp`, caption: chapterFigs[n].caption, w: chapterFigs[n].w, h: chapterFigs[n].h });
  const mine = buildSheet({ lines, states: new Map(mastery.map((m) => [m.line_id, stateFromRow(m)])), cards, now: new Date(), figures: new Set(Object.keys(chapterFigs)) });
  const [ai, yearly] = await Promise.all([approvedSheet(chapterId).catch(() => null), chapterYearly(chapterId).catch(() => null)]);
  // first visit to a chapter without a sheet: write it now, after this page is sent (the student never waits)
  if (!ai) after(() => generateSheet(chapterId).then(() => undefined));
  const mode = ncertTextMode();
  const txt = (x: string) => ncertExcerpt(x, mode, 45);
  const askedOf = new Map(lines.map((l) => [l.id, l.asked]));
  const known = mine.top.filter((l) => l.known).length;
  const L = (k: string, v: Record<string, string | number> = {}) => tf(lang, k as MsgKey, v);
  const labels: Record<string, string> = {
    sheetName: L("shName"),
    readTime: L("shRead"),
    mastery: L("shMastery", { k: known, n: mine.top.length }),
    in60: L("shIn60"),
    facts: L("shFacts"),
    numbers: L("shNumbers"),
    tricks: L("shTricks"),
    helps: L("shHelps"),
    traps: L("shTraps"),
    top: L("sheetTop"),
    topNone: L("sheetTopNone"),
    known: L("sheetKnown"),
    askedX: L("shAskedX", { n: "{n}" }),
    writing: L("shWriting"),
    weak: L("sheetWeak"),
    weakNone: L("sheetWeakNone"),
    wrongLast: L("sheetWrongLast"),
    fading: L("sheetFading", { p: "{p}" }),
    recall: L("sheetCards"),
    tapShow: L("shTapShow"),
    tapHide: L("shTapHide"),
    testHead: L("shTestHead"),
    testHelp: L("shTestHelp"),
    footer: L("shFooter"),
  };
  const subject = t(lang, groupOf(ch.subject_id as SubjectId) as MsgKey);
  // Hindi-medium: the sheet's AI points and NCERT lines in Hindi (checked twice); what is not ready yet is translated
  // after this page is sent and shows on the next open. Mnemonics stay as written (a translated trick stops working).
  const sheetItems = ai
    ? [
        ...ai.summary.map((x, i) => ({ id: `${chapterId}/summary/${i}`, text: x.text })),
        ...ai.facts.map((x, i) => ({ id: `${chapterId}/fact/${i}`, text: x.text })),
        ...ai.numbers.map((x, i) => ({ id: `${chapterId}/number/${i}`, text: x.what })),
        ...ai.mnemonics.map((x, i) => ({ id: `${chapterId}/for/${i}`, text: x.for })),
        ...ai.traps.map((x, i) => ({ id: `${chapterId}/trap/${i}`, text: x.text })),
      ]
    : [];
  const lineItems = [...mine.top, ...mine.weak].map((l) => ({ id: l.id, text: l.text }));
  let hi = new Map<string, string>();
  let hiPending = false;
  if (lang === "hi") {
    const [a, b] = await Promise.all([cachedHindi(db, "sheet", sheetItems), cachedHindi(db, "line", lineItems)]);
    hi = new Map([...a, ...b]);
    hiPending = a.size < sheetItems.length || b.size < new Set(lineItems.map((l) => l.id)).size;
    if (hiPending) {
      const admin = getSupabaseAdminServer();
      after(() => translateItems(admin, "sheet", sheetItems, { purpose: "translate-live" }).then(() => translateItems(admin, "line", lineItems, { purpose: "translate-live" })).then(() => undefined));
    }
  }
  const h = (id: string, en: string) => hi.get(id) ?? en;

  return (
    <Shell nav title={t(lang, "shName")} lang={lang}>
      <style>{`@media print { nav, header, footer, .print\\:hidden { display: none !important; } body { background: white !important; } @page { margin: 12mm; } }`}</style>
      {hiPending && <p className="mb-3 text-sm text-zinc-600 print:hidden dark:text-zinc-400">{t(lang, "sheetHiPending")}</p>}
      <SheetView
        labels={labels}
        chapter={name}
        subject={subject}
        yearly={yearly !== null && yearly > 0 ? L("shYearly", { n: yearly }) : null}
        mastery={{ known, of: mine.top.length }}
        ai={
          ai
            ? {
                summary: ai.summary.map((s, i) => h(`${chapterId}/summary/${i}`, s.text)),
                facts: ai.facts.map((f, i) => ({ text: h(`${chapterId}/fact/${i}`, f.text), asked: askedOf.get(f.line) ?? 0 })),
                numbers: ai.numbers.map(({ what, value }, i) => ({ what: h(`${chapterId}/number/${i}`, what), value })),
                mnemonics: ai.mnemonics.map((m, i) => ({ text: m.text, for: h(`${chapterId}/for/${i}`, m.for) })),
                traps: ai.traps.map((x, i) => h(`${chapterId}/trap/${i}`, x.text)),
              }
            : null
        }
        pending={!ai}
        top={mine.top.map((l) => ({ id: l.id, text: txt(h(l.id, l.text)), asked: l.asked, lastAsked: l.lastAsked, known: l.known, figs: l.figures.map(figOf) }))}
        weak={mine.weak.map((l) => ({ id: l.id, text: txt(h(l.id, l.text)), wrongLast: l.wrongLast, recall: l.recall, figs: l.figures.map(figOf) }))}
        cards={mine.cards.map((c, i) => ({ key: `${c.lineId}-${i}`, prompt: c.prompt, answer: c.answer }))}
        actions={
          <>
            <PrintButton label={t(lang, "sheetPrint")} className={`${secondaryButtonCls} !border-white/40 !bg-white/10 !text-white`} />
            <Link href={`/ncert/read/${chapterId}`} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand-100 underline-offset-2 hover:underline">
              {t(lang, "sheetBack")}
            </Link>
          </>
        }
        testButton={
          <form action={startSheetTest} className="flex flex-col gap-2">
            <input type="hidden" name="chapter" value={chapterId} />
            {e && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, e === "errBuildLimit" ? "errBuildLimit" : "shTestNone")}</p>}
            <button type="submit" className={`${buttonCls} w-full justify-center sm:w-auto sm:self-start`}>
              {t(lang, "shTestStart")}
            </button>
          </form>
        }
      />
    </Shell>
  );
}
