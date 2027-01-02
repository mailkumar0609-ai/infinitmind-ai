import { EXAM_SUBJECTS } from "@/config/neetPattern";
import { ncertTextMode } from "@/config/content";
import type { StudentProfile } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { chapterStats } from "@/lib/jee/progress";
import { ncertExcerptAround } from "@/lib/ncertText";
import { searchPassages } from "@/lib/rag/retrieve";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getBuilderChapters } from "@/lib/tests/builder";
import { NcertSource } from "@/app/(student)/ncert/NcertSource";
import { Shell, Tile, buttonCls, inputCls } from "@/app/ui";
import { ChapterLinks } from "./ChapterLinks";

/** NCERT page of a JEE student: the chapters JEE Main asks, and the Physics/Chemistry book search. No NEET forecasts. */
export async function JeeRead({ q, profile }: { q: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const [chapters, found] = await Promise.all([
    getBuilderChapters(lang, "jee-main"),
    q.length >= 2 ? getSupabaseServer().then((db) => searchPassages(db, q, { limit: 16 })) : Promise.resolve([]),
  ]);
  const name = new Map(chapters.map((c) => [c.id, c.name]));
  const hits = found.filter((p) => name.has(p.chapterId)).slice(0, 8); // Biology passages are left out
  const mode = ncertTextMode();
  const stats = chapterStats([], chapters);
  return (
    <Shell nav title={t(lang, "navNcert")} lang={lang} wide>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 flex flex-col">
          <Tile href="/notes" label={t(lang, "jnTitle")} value={t(lang, "jnIdeas")} tone="good" />
        </div>
        <Tile href="/coverage" label={t(lang, "jeeChancesTitle")} value={t(lang, "jeeChancesValue")} tone="good" />
        <Tile href="/cards" label={t(lang, "jeeCardsTile")} value={t(lang, "jeeCardsValue")} tone="good" />
        <Tile href="/teach" label={t(lang, "jeeReadLessons")} value={t(lang, "jeeReadLessonsHelp")} tone="good" />
        <Tile href="/ask" label={t(lang, "askTitle")} value={t(lang, "askHubValue")} tone="good" />
      </div>
      <section aria-labelledby="search-title" className="flex w-full flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 id="search-title" className="font-semibold text-brand-950 dark:text-white">
          {t(lang, "ncertSearchTitle")}
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jeeReadSearchHelp")}</p>
        <form action="/ncert" role="search" className="flex w-full flex-col gap-2 sm:flex-row">
          <input name="q" type="search" defaultValue={q} required minLength={2} maxLength={300} className={`${inputCls} h-11 min-w-0 flex-1`} aria-labelledby="search-title" />
          <button type="submit" className={`${buttonCls} h-11 px-7`}>
            {t(lang, "ncertSearchButton")}
          </button>
        </form>
      </section>
      {q && hits.length === 0 && <p className="text-sm">{t(lang, "ncertNoResults")}</p>}
      {hits.length > 0 && (
        <ol className="flex flex-col gap-4">
          {hits.map((h) => (
            <li key={h.id} className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
              <p className="text-xs font-medium text-brand-800 dark:text-brand-300">
                NCERT · {name.get(h.chapterId)} · {h.heading}
              </p>
              <p className="text-sm leading-relaxed">{ncertExcerptAround(h.content, q, mode)}</p>
              <NcertSource chapterId={h.chapterId} lang={lang} />
            </li>
          ))}
        </ol>
      )}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jeeReadHelp")}</p>
      {EXAM_SUBJECTS["jee-main"].map((s, i) => (
        <details key={s} open={i === 0 && !q} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="cursor-pointer font-semibold text-brand-950 dark:text-white">{t(lang, s)}</summary>
          <div className="pt-3">
            <ChapterLinks lang={lang} showSubject={false} chapters={stats.filter((c) => c.subject === s)} />
          </div>
        </details>
      ))}
    </Shell>
  );
}
