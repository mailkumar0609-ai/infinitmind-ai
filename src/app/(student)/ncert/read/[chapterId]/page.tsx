import { Suspense } from "react";
import { isChapterId } from "@/config/neetPattern";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { chapterLines } from "@/lib/lines/server";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, STATUS_CLS, StatusLegend, linkCls } from "@/app/ui";

type Params = Promise<{ chapterId: string }>;

export default function ReadPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Read params={params} />
    </Suspense>
  );
}

async function Read({ params }: { params: Params }) {
  const { chapterId } = await params;
  if (!isChapterId(chapterId)) notFound();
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
      <StatusLegend lang={lang}>
        <li>★ = {t(lang, "tier_gold")}</li>
      </StatusLegend>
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
