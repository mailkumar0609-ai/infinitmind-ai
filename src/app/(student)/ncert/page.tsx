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
import { t } from "@/lib/i18n";
import { Shell, Loading, Tile, buttonCls, inputCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ncertExcerptAround } from "@/lib/ncertText";
import { NcertSource } from "./NcertSource";
import { searchPassages } from "@/lib/rag/retrieve";

type SP = Promise<Record<string, string | string[] | undefined>>;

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
    <Shell nav title={t(lang, "ncertSearchTitle")} lang={lang} wide>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(lang, "ncertSearchHelp")}
      </p>
      <form action="/ncert" className="flex flex-col gap-2 sm:flex-row">
        <input
          name="q"
          defaultValue={q}
          required
          maxLength={300}
          className={`${inputCls} flex-1`}
          aria-label={t(lang, "ncertSearchTitle")}
        />
        <select
          name="chapter"
          defaultValue={chapter}
          className={inputCls}
          aria-label={t(lang, "chapterCol")}
        >
          <option value="">{t(lang, "ncertAllChapters")}</option>
          {GROUPS.map((g) => (
            <optgroup key={g} label={t(lang, g)}>
              {(chapters ?? [])
                .filter((c) =>
                  SUBJECT_GROUPS[g].includes(c.subject_id as SubjectId),
                )
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ncert_class}.{c.ncert_chapter_no} {name.get(c.id)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <button type="submit" className={buttonCls}>
          {t(lang, "ncertSearchButton")}
        </button>
      </form>

      {q && hits.length === 0 && (
        <p className="text-sm">{t(lang, "ncertNoResults")}</p>
      )}
      <ol className="flex flex-col gap-4">
        {hits.map((h) => (
          <li
            key={h.id}
            className="flex flex-col gap-1 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
          >
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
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
