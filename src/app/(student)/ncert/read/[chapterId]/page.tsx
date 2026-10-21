import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { chapterLines } from "@/lib/lines/server";
import type { LineStatus } from "@/lib/lines";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";

type Params = Promise<{ chapterId: string }>;

export default function ReadPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Read params={params} />
    </Suspense>
  );
}

const STATUS_CLS: Record<LineStatus, string> = {
  mastered: "bg-emerald-100 dark:bg-emerald-900/40",
  practised: "bg-amber-100 dark:bg-amber-900/40",
  fading: "bg-orange-200 dark:bg-orange-900/50",
  unseen: "",
};

async function Read({ params }: { params: Params }) {
  const { chapterId } = await params;
  if (!/^bio1[12]-ch\d{2}$/.test(chapterId)) notFound();
  const { profile } = await requireStudent(`/ncert/read/${chapterId}`);
  const lang = profile.preferredLanguage;
  const supabase = await getSupabaseServer();
  const [{ data: chapter }, sections] = await Promise.all([
    supabase.from("chapters").select("name_en, name_hi, ncert_class, ncert_chapter_no").eq("id", chapterId).maybeSingle(),
    chapterLines(chapterId),
  ]);
  if (!chapter) notFound();
  const title = `${chapter.ncert_class}.${chapter.ncert_chapter_no} ${(lang === "hi" && chapter.name_hi) || chapter.name_en}`;

  return (
    <Shell nav title={title} lang={lang} wide>
      <ul className="flex flex-wrap gap-3 text-xs">
        {(["mastered", "practised", "fading", "unseen"] as LineStatus[]).map((s) => (
          <li key={s} className="flex items-center gap-1">
            <span className={`inline-block h-3 w-5 rounded border border-zinc-300 dark:border-zinc-700 ${STATUS_CLS[s]}`} />
            {t(lang, s === "mastered" ? "legendMastered" : s === "practised" ? "legendPractised" : s === "fading" ? "legendFading" : "legendUnseen")}
          </li>
        ))}
        <li>★ = {t(lang, "tier_gold")}</li>
      </ul>
      {sections.map((s) => (
        <section key={s.sectionId} className="flex flex-col gap-1">
          <h2 className="font-semibold">{s.heading}</h2>
          <p className="leading-relaxed">
            {s.lines.map((l) => (
              <span
                key={l.id}
                className={`rounded px-0.5 ${STATUS_CLS[l.status]} ${l.tier === "rest" ? "text-zinc-500 dark:text-zinc-400" : ""}`}
                title={l.asked > 0 ? tf(lang, "goldMark", { n: l.asked }) : undefined}
              >
                {l.tier === "gold" && <span className="text-amber-600">★ </span>}
                {l.text}{" "}
              </span>
            ))}
          </p>
        </section>
      ))}
      <p className="flex gap-4">
        <Link href="/coverage" className={linkCls}>
          {t(lang, "coverageLink")}
        </Link>
        <Link href="/cards" className={linkCls}>
          {t(lang, "cardsTitle")}
        </Link>
      </p>
    </Shell>
  );
}
