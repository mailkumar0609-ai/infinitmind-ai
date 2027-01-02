import { Suspense } from "react";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { searchQuestions, SEARCH_LIMIT, type Found } from "@/lib/tests/searchServer";
import { QuestionPicture } from "@/app/QuestionPicture";
import { ErrorText, Loading, Shell, buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";
import { startFoundTest } from "./actions";

type SP = Promise<{ q?: string; e?: string }>;
export default function SearchPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

const ERRORS: MsgKey[] = ["errBuildLimit", "errNotEnough", "errBuildFailed"];

async function Search({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").slice(0, 80);
  const { profile } = await requireStudent("/search");
  const lang = profile.preferredLanguage;
  const [r, consent] = await Promise.all([q.trim() ? searchQuestions(q, profile.exam, profile.jeeGoal, lang === "hi") : null, getConsentState(profile)]);
  return <SearchView lang={lang} q={q} r={r} canStart={consent.tracking} error={ERRORS.find((k) => k === sp.e) ?? null} />;
}

const TONE = { easy: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200", medium: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200", hard: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200" };

export function SearchView({ lang, q, r, canStart, error }: { lang: Lang; q: string; r: { found: Found[]; total: number } | null; canStart: boolean; error: MsgKey | null }) {
  // one test holds one exam's questions
  const groups = r ? [...new Set(r.found.map((f) => f.exam))] : [];
  return (
    <Shell nav title={t(lang, "srTitle")} lang={lang}>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} maxLength={80} required aria-label={t(lang, "srTitle")} placeholder={t(lang, "srHint")} className={`${inputCls} min-w-0 flex-1`} />
        <button className={buttonCls}>{t(lang, "srGo")}</button>
      </form>
      {error && <ErrorText lang={lang} error={error} />}
      {!r && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "srHelp")}</p>}
      {r && <p className="font-semibold">{r.total === 0 ? t(lang, "srNone") : tf(lang, r.total > SEARCH_LIMIT ? "srFirst" : "srFound", { n: r.total, m: SEARCH_LIMIT })}</p>}
      {canStart &&
        groups.map((exam) => {
          const ids = r!.found.filter((f) => f.exam === exam).map((f) => f.id);
          return (
            <form key={exam} action={startFoundTest}>
              <input type="hidden" name="ids" value={ids.join(",")} />
              <input type="hidden" name="exam" value={exam} />
              <input type="hidden" name="q" value={q} />
              <button className={secondaryButtonCls}>{tf(lang, "srTry", { n: ids.length, e: exam === "jee-advanced" ? "JEE Advanced" : exam === "jee-main" ? "JEE Main" : "NEET" })}</button>
            </form>
          );
        })}
      <ol className="flex flex-col gap-4">
        {r?.found.map((f) => (
          <li key={f.id} className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <p className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <span>{f.id.replace(/_q.*$/, "").replace(/_/g, " ")}</span>
              {f.level && <span className={`rounded-full px-2 py-0.5 font-medium ${TONE[f.level]}`}>{t(lang, `lv_${f.level}` as MsgKey)}</span>}
            </p>
            {f.stem && <p className="whitespace-pre-line">{f.stem}</p>}
            {f.picture && <QuestionPicture src={f.picture} whole={f.whole} alt={f.whole ? t(lang, "pictureQuestionAlt") : ""} />}
          </li>
        ))}
      </ol>
      {r?.found.some((f) => f.level) && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "lvNote")}</p>}
    </Shell>
  );
}
