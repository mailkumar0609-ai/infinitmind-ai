import { Suspense } from "react";
import {
  GROUPS,
  SUBJECTS,
  SUBJECT_GROUPS,
  isChapterId,
  type SubjectId,
} from "@/config/neetPattern";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { highlight } from "@/lib/report";
import Link from "next/link";
import { JeeRead } from "@/app/jee/JeeRead";
import { t, type Lang } from "@/lib/i18n";
import { Shell, Loading, Tile, buttonCls, inputCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ncertExcerptAround } from "@/lib/ncertText";
import { NcertSource } from "./NcertSource";
import { searchPassages } from "@/lib/rag/retrieve";

type SP = Promise<Record<string, string | string[] | undefined>>;

/** One tap fills the search with a typical doubt, so students see what kind of text works. */
const SEARCH_EXAMPLES: Record<Lang, string[]> = {
  en: ["photoelectric effect", "why is the energy pyramid always upright", "sp2 hybridisation"],
  hi: ["प्रकाश-संश्लेषण", "ऊर्जा पिरामिड हमेशा सीधा क्यों होता है", "photoelectric effect"],
};

export default function NcertPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Ncert searchParams={searchParams} />
    </Suspense>
  );
}

interface Hit {
  id: string;
  chapter_id: string;
  heading: string | null;
  content: string;
}

const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

async function Ncert({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { profile } = await requireStudent("/ncert");
  const lang = profile.preferredLanguage;
  if (profile.exam === "jee-main") return <JeeRead q={one(sp.q).trim().slice(0, 300)} profile={profile} />;
  const mode = ncertTextMode();
  const q = one(sp.q).trim().slice(0, 300);
  const chapter = isChapterId(one(sp.chapter)) ? one(sp.chapter) : "";

  const supabase = await getSupabaseServer();
  const [{ data: chapters }, search] = await Promise.all([
    supabase
      .from("chapters")
      .select("id, subject_id, name_en, name_hi, ncert_class, ncert_chapter_no")
      .eq("in_current_syllabus", true)
      .in("subject_id", SUBJECTS)
      .order("ncert_class")
      .order("ncert_chapter_no"),
    q ? searchPassages(supabase, q, { chapter: chapter || null, limit: 8 }) : Promise.resolve([]),
  ]);
  const name = new Map(
    (chapters ?? []).map((c) => [
      c.id as string,
      ((lang === "hi" && c.name_hi) || c.name_en) as string,
    ]),
  );
  const hits: Hit[] = search.map((p) => ({ id: p.id, chapter_id: p.chapterId, heading: p.heading, content: p.content }));

  return (
    <Shell nav title={t(lang, "navNcert")} lang={lang} wide>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile href="/teach" label={t(lang, "classLibTitle")} value={t(lang, "classLibAll")} tone="good" />
        <Tile href="/ask" label={t(lang, "askTitle")} value={t(lang, "askHubValue")} tone="good" />
        <Tile
          href="/ncert/first"
          label={t(lang, "readFirstTitle")}
          value={t(lang, "ncertHubFirst")}
          tone="good"
        />
        <Tile
          href="/ncert/paragraphs"
          label={t(lang, "hotTitle")}
          value={t(lang, "ncertHubHot")}
          tone="good"
        />
        <Tile
          href="/coverage"
          label={t(lang, "coverageTitle")}
          value={t(lang, "ncertHubRead")}
        />
        <Tile
          href="/cards"
          label={t(lang, "cardsTitle")}
          value={t(lang, "ncertHubCards")}
        />
      </div>
      <section aria-labelledby="search-title" className="flex w-full flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] md:p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-1">
          <h2 id="search-title" className="font-semibold text-brand-950 dark:text-white">
            {t(lang, "ncertSearchTitle")}
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "ncertSearchHelp")}</p>
        </div>
        <form action="/ncert" role="search" className="flex w-full flex-col gap-2 sm:flex-row sm:items-stretch">
          <div className="relative min-w-0 flex-1">
            <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="q"
              name="q"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              defaultValue={q}
              required
              minLength={2}
              maxLength={300}
              placeholder={t(lang, "ncertSearchPlaceholder")}
              className={`${inputCls} h-11 w-full pl-10`}
              aria-labelledby="search-title"
            />
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <select name="chapter" defaultValue={chapter} className={`${inputCls} h-11 min-w-0 flex-1 sm:w-56 sm:flex-none`} aria-label={t(lang, "chapterCol")}>
              <option value="">{t(lang, "ncertAllChapters")}</option>
              {GROUPS.map((g) => (
                <optgroup key={g} label={t(lang, g)}>
                  {(chapters ?? [])
                    .filter((c) => SUBJECT_GROUPS[g].includes(c.subject_id as SubjectId))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.ncert_class}.{c.ncert_chapter_no} {name.get(c.id)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button type="submit" className={`${buttonCls} h-11 shrink-0 px-7`}>
              {t(lang, "ncertSearchButton")}
            </button>
          </div>
        </form>
        {!q && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-zinc-500">{t(lang, "ncertSearchTry")}</span>
            {SEARCH_EXAMPLES[lang].map((ex) => (
              <Link key={ex} href={`/ncert?q=${encodeURIComponent(ex)}`} className="rounded-full bg-brand-50 px-3 py-1 text-brand-800 hover:bg-brand-100 dark:bg-brand-950/60 dark:text-brand-200">
                {ex}
              </Link>
            ))}
          </div>
        )}
      </section>

      {q && hits.length === 0 && (
        <p className="text-sm">{t(lang, "ncertNoResults")}</p>
      )}
      <ol className="flex flex-col gap-4">
        {hits.map((h) => (
          <li
            key={h.id}
            className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
          >
            <p className="text-xs font-medium text-brand-800 dark:text-brand-300">
              NCERT · {name.get(h.chapter_id) ?? h.chapter_id} · {h.heading}
            </p>
            <Passage text={ncertExcerptAround(h.content, q, mode)} query={q} />
            <NcertSource chapterId={h.chapter_id} lang={lang} />
          </li>
        ))}
      </ol>
    </Shell>
  );
}

function Passage({ text, query }: { text: string; query: string }) {
  return (
    <p className="text-sm leading-relaxed">
      {highlight(text, query).map((p, i) =>
        p.hit ? (
          <mark
            key={i}
            className="rounded bg-amber-200 px-0.5 dark:bg-amber-700/60"
          >
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}
