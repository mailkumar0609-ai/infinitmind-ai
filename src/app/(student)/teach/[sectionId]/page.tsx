import { Suspense } from "react";
import { TEACHER } from "@/config/content";
import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { SECTION_ID_RE } from "@/lib/lessonMark";
import type { LessonContent } from "@/lib/agents/lesson";
import type { Variant } from "@/lib/agents/teachingLayer";
import { sectionMisconceptions } from "@/lib/agents/teachingLayer";
import { chapterMisconceptions } from "@/lib/agent/trapServer";
import { cachedHindi, translateItems } from "@/lib/agent/translateServer";
import { nextScheduled } from "@/lib/agent/classSessionServer";
import { pageAll } from "@/lib/db/pageAll";
import { personalKind, sectionRecord } from "@/lib/classOpening";
import { figuresForPoints, nextClass } from "@/lib/classPlan";
import figuresByChapter from "../../../../../data/processed/ncert_figures.json";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ClassPlayer, type ClassData } from "./ClassPlayer";

type Params = Promise<{ sectionId: string }>;

type Search = Promise<{ e?: string }>;

export default function ClassPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={<Loading />}>
      <Class params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** The AI teacher's live class for one NCERT section, built from the approved lesson and its checked teaching layer. */
async function Class({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { sectionId } = await params;
  const { e } = await searchParams;
  if (!SECTION_ID_RE.test(sectionId)) notFound();
  const { user, profile } = await requireStudent(`/teach/${sectionId}`);
  const lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const [{ data: rows }, { data: section }] = await Promise.all([
    db.from("lessons").select("id, chapter_id, content, sources").eq("section_id", sectionId).eq("lang", "en").order("created_at", { ascending: false }).limit(1),
    db.from("ncert_sections").select("section_no, title_en, chapter_id, chapters(name_en, name_hi)").eq("id", sectionId).maybeSingle(),
  ]);
  if (!section) notFound();
  const title = `${section.section_no} ${section.title_en}`;
  const lesson = rows?.[0];
  if (!lesson) {
    return (
      <Shell nav title={title} lang={lang}>
        <p className="text-sm">{t(lang, "classNone")}</p>
        <Link href={`/ncert/read/${section.chapter_id}`} className={linkCls}>{t(lang, "lessonBack")}</Link>
      </Shell>
    );
  }
  const c = lesson.content as LessonContent;
  const lines = await pageAll<{ id: string; asked: number }>((f, to) => db.from("ncert_lines").select("id, asked").eq("section_id", sectionId).order("id").range(f, to));
  const [{ data: layer }, groups, { data: links }] = await Promise.all([
    db.from("lesson_teaching").select("variants").eq("lesson_id", lesson.id).maybeSingle(),
    chapterMisconceptions(db, section.chapter_id as string),
    lines.length ? db.from("question_lines").select("question_id").in("line_id", lines.slice(0, 300).map((l) => l.id)) : Promise.resolve({ data: [] as { question_id: string }[] }),
  ]);
  const variants = ((layer?.variants as Variant[] | null) ?? []);
  const vOf = (i: number, style: Variant["style"]) => variants.find((v) => v.point === i + 1 && v.style === style)?.text ?? null;
  const misc = sectionMisconceptions(groups, new Set((links ?? []).map((l) => l.question_id as string)));
  const chap = section.chapters as unknown as { name_en: string; name_hi: string | null } | null;
  const open = (l: "en" | "hi") => tf(l, "classOpen", { t: TEACHER.name[l], s: section.title_en as string, n: section.section_no as string, c: (l === "hi" && chap?.name_hi) || chap?.name_en || "" });
  // the student's own past answers on this section's questions (row-level security shows only their own)
  const qIds = [...new Set((links ?? []).map((l) => l.question_id as string))].slice(0, 300);
  const [{ data: past }, { data: keyRows }] = qIds.length
    ? await Promise.all([db.from("responses").select("question_id, chosen, answered_at").in("question_id", qIds), db.from("questions").select("id, answer").in("id", qIds)])
    : [{ data: [] }, { data: [] }];
  const rec = sectionRecord((past ?? []) as { question_id: string; chosen: string | null; answered_at: string }[], new Map((keyRows ?? []).map((k) => [k.id as string, (k.answer as string | null) ?? null])));
  const mine = (l: "en" | "hi") => {
    const k = personalKind(rec);
    return k ? tf(l, k, { n: rec.tried, w: rec.wrong }) : "";
  };
  // the next section of this chapter that already has a class
  const [{ data: chapSecs }, { data: readyRows }] = await Promise.all([
    db.from("ncert_sections").select("id, section_no, title_en").eq("chapter_id", section.chapter_id as string).eq("in_current_syllabus", true),
    db.from("lessons").select("section_id").eq("chapter_id", section.chapter_id as string).eq("lang", "en").eq("status", "approved").is("withdrawn_at", null),
  ]);
  const inSchedule = await nextScheduled(user.id, sectionId).catch(() => null);
  const chapterNext = nextClass((chapSecs ?? []) as { id: string; section_no: string; title_en: string }[], new Set((readyRows ?? []).map((r) => r.section_id as string)), sectionId);
  // after this class: the next class of the student's timetable (else the next ready section of this chapter)
  const next = inSchedule ?? (chapterNext ? { ...chapterNext, today: true } : null);
  // NCERT figures on the board: the figure a point's cited NCERT text refers to (images already in /ncert-fig)
  const chapterFigs = ((figuresByChapter as unknown as Record<string, Record<string, { caption: string; w: number; h: number }>>)[section.chapter_id as string] ?? {});
  const figIds = figuresForPoints(c.idea, ((lesson.sources as { n: number; text: string }[] | null) ?? []), new Set(Object.keys(chapterFigs).filter((k) => !k.startsWith("t"))));
  const figOf = (i: number) => {
    const n = figIds[i];
    return n ? { src: `/ncert-fig/${section.chapter_id}/${n}.webp`, caption: chapterFigs[n].caption, w: chapterFigs[n].w, h: chapterFigs[n].h } : null;
  };
  const asked = lines.reduce((n, l) => n + Number(l.asked), 0);

  const en: ClassData = {
    title,
    opening: [open("en"), mine("en"), asked > 0 ? tf("en", "classAsked", { n: asked }) : "", misc[0] ? tf("en", "classWatch", { m: misc[0].name }) : ""].filter(Boolean).join(" "),
    points: c.idea.map((p, i) => ({ text: p.text, analogy: vOf(i, "analogy"), steps: vOf(i, "steps"), ask: vOf(i, "ask"), memory: vOf(i, "memory"), figure: figOf(i) })),
    example: c.example ? { problem: c.example.problem, steps: c.example.steps, answer: c.example.answer } : null,
    traps: [{ name: t("en", "classTopMistake"), fix: c.trap.text.replace(/\s*\[\d{1,2}\]/g, "") }, ...misc.map((m) => ({ name: m.name, fix: m.fix }))],
    check: c.check.map((q) => ({ stem: q.stem, options: q.options, answer: q.answer, explanation: q.explanation })),
  };

  // Hindi-medium: every text of the class in Hindi when its checked translation is ready (else English this time)
  let data = en;
  if (lang === "hi") {
    const id = (k: string) => `class/${lesson.id}/${k}`;
    const items = [
      ...en.points.flatMap((p, i) => [{ id: id(`p${i}`), text: p.text }, ...(p.analogy ? [{ id: id(`p${i}a`), text: p.analogy }] : []), ...(p.steps ? [{ id: id(`p${i}s`), text: p.steps }] : []), ...(p.ask ? [{ id: id(`p${i}q`), text: p.ask }] : []), ...(p.memory ? [{ id: id(`p${i}m`), text: p.memory }] : [])]),
      ...(en.example ? [{ id: id("ex"), text: en.example.problem }, { id: id("exa"), text: en.example.answer }, ...en.example.steps.map((s, i) => ({ id: id(`ex${i}`), text: s }))] : []),
      ...en.traps.flatMap((x, i) => [{ id: id(`t${i}n`), text: x.name }, { id: id(`t${i}f`), text: x.fix }]),
      ...en.check.flatMap((q, i) => [{ id: id(`q${i}`), text: q.stem }, { id: id(`q${i}e`), text: q.explanation }, ...Object.entries(q.options).map(([l, o]) => ({ id: id(`q${i}${l}`), text: o }))]),
    ];
    const hi = await cachedHindi(db, "sheet", items);
    if (hi.size < items.length) after(() => translateItems(getSupabaseAdminServer(), "sheet", items, { purpose: "translate-live" }).then(() => undefined));
    const h = (k: string, s: string) => hi.get(id(k)) ?? s;
    data = {
      ...en,
      opening: [open("hi"), mine("hi"), asked > 0 ? tf("hi", "classAsked", { n: asked }) : "", misc[0] ? tf("hi", "classWatch", { m: h("t1n", misc[0].name) }) : ""].filter(Boolean).join(" "),
      points: en.points.map((p, i) => ({ text: h(`p${i}`, p.text), analogy: p.analogy && h(`p${i}a`, p.analogy), steps: p.steps && h(`p${i}s`, p.steps), ask: p.ask && h(`p${i}q`, p.ask), memory: p.memory && h(`p${i}m`, p.memory), figure: p.figure })),
      example: en.example && { problem: h("ex", en.example.problem), answer: h("exa", en.example.answer), steps: en.example.steps.map((s, i) => h(`ex${i}`, s)) },
      traps: en.traps.map((x, i) => ({ name: i === 0 ? t("hi", "classTopMistake") : h(`t${i}n`, x.name), fix: h(`t${i}f`, x.fix) })),
      check: en.check.map((q, i) => ({
        ...q,
        stem: h(`q${i}`, q.stem),
        explanation: h(`q${i}e`, q.explanation),
        options: Object.fromEntries(Object.entries(q.options).map(([l, o]) => [l, h(`q${i}${l}`, o)])) as typeof q.options,
      })),
    };
  }

  return (
    <Shell nav title={title} lang={lang}>
      {e && <p className="rounded-md bg-amber-50 p-2 text-sm dark:bg-amber-950/40">{t(lang, e === "errBuildLimit" ? "errBuildLimit" : "classPracticeNone")}</p>}
      <ClassPlayer data={data} lang={lang} id={sectionId} mode={ncertTextMode()} nextLesson={next} name={profile.displayName?.trim().split(/\s+/)[0] || null} />
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/teach" className={linkCls}>{t(lang, "schedBack")}</Link>
        <Link href={`/ncert/lesson/${sectionId}`} className={linkCls}>{t(lang, "classNotes")}</Link>
        <Link href={`/ncert/read/${section.chapter_id}`} className={linkCls}>{t(lang, "lessonBack")}</Link>
      </div>
    </Shell>
  );
}
