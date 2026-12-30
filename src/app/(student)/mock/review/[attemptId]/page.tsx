import { Suspense } from "react";
import Link from "next/link";
import { QuestionPicture } from "@/app/QuestionPicture";
import { givenText, keyText } from "@/lib/jee/answers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { postMortemFor } from "@/lib/agent/postMortemServer";
import { startPostMortemRetry } from "@/app/(student)/tests/actions";
import { ncertExcerpt } from "@/lib/ncertText";
import { ncertTextMode } from "@/config/content";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

/** Mock post-mortem: the 10 mistakes worth the most marks, why, the NCERT line, and a retry of similar new questions. */
export default function PostMortemPage({ params, searchParams }: { params: Promise<{ attemptId: string }>; searchParams: Promise<{ e?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <PostMortem params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const card = "flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";
const BADGE: Record<string, string> = {
  careless: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
  easy_skip: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100",
  time_sink: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-100",
  concept: "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100",
  guess: "bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100",
};

async function PostMortem({ params, searchParams }: { params: Promise<{ attemptId: string }>; searchParams: Promise<{ e?: string }> }) {
  await connection();
  const { attemptId } = await params;
  const { user, profile } = await requireStudent(`/mock/review/${attemptId}`);
  const lang: Lang = profile.preferredLanguage;
  const { e } = await searchParams;
  const v = await postMortemFor(user.id, attemptId, lang).catch(() => null);
  if (!v) notFound();
  const jee = v.items.some((i) => i.q.pictureOnly);
  const mode = ncertTextMode();
  const opt = (q: (typeof v.items)[number]["q"], key: unknown) => {
    const label = Array.isArray(key) ? key[0] : key;
    const o = q.options.find((x) => x.label === label);
    return o ? `(${o.label}) ${(lang === "hi" && o.textHi) || o.textEn}` : t(lang, "pmBlank");
  };

  return (
    <Shell nav title={t(lang, "pmTitle")} lang={lang}>
      {v.items.length === 0 ? (
        <p className={card}>{t(lang, "pmNone")}</p>
      ) : (
        <>
          <section className="flex flex-col gap-2 rounded-2xl bg-brand-50 p-4 text-brand-950 dark:bg-brand-950/50 dark:text-brand-100">
            <p className="text-lg font-semibold">{tf(lang, "pmHead", { n: v.items.length, m: v.pm.winBack })}</p>
            <p className="text-sm leading-relaxed">{t(lang, jee ? "jeePmHow" : "pmHow")}</p>
          </section>

          <ol className="flex flex-col gap-3">
            {v.items.map((i, k) => (
              <li key={i.questionId} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {k + 1}. {i.q.chapterName ?? ""}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[i.kind]}`}>
                    {t(lang, `pmKind_${i.kind}` as MsgKey)} · {tf(lang, "pmMarks", { m: i.marks })}
                  </span>
                </div>
                {i.q.pictureOnly && i.q.diagramUrl && <QuestionPicture src={(lang === "hi" && i.q.diagramUrlHi) || i.q.diagramUrl} whole alt={t(lang, "pictureQuestionAlt")} />}
                <p className="text-sm leading-relaxed">{((lang === "hi" && i.q.stemHi) || i.q.stemEn).slice(0, 260)}</p>
                <p className="text-sm">
                  <span className="text-zinc-600 dark:text-zinc-400">{t(lang, "pmYours")}</span> {i.q.pictureOnly ? (givenText(i.q) ?? t(lang, "pmBlank")) : opt(i.q, i.q.chosen)}
                  <br />
                  <span className="text-zinc-600 dark:text-zinc-400">{t(lang, "pmRight")}</span> <span className="font-semibold">{i.q.pictureOnly ? keyText(i.q, t(lang, "orWord")) : opt(i.q, i.q.answer)}</span>
                </p>
                <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{t(lang, (jee && (i.kind === "easy_skip" || i.kind === "concept") ? `jeePmWhy_${i.kind}` : `pmWhy_${i.kind}`) as MsgKey)}</p>
                {i.q.passages[0] && (
                  <blockquote className="border-l-4 border-brand-300 pl-3 text-sm leading-relaxed text-zinc-700 dark:border-brand-700 dark:text-zinc-300">
                    <span className="block text-xs font-semibold">NCERT · {i.q.passages[0].heading}</span>
                    {ncertExcerpt(i.q.passages[0].content, mode, 45)}
                  </blockquote>
                )}
                <Link href={`/attempts/${attemptId}/report`} className={`${linkCls} text-sm`}>
                  {t(lang, "pmExplain")}
                </Link>
              </li>
            ))}
          </ol>

          <section className={card}>
            <p className="text-sm">{tf(lang, jee ? "jeePmRetryHelp" : "pmRetryHelp", { n: v.items.filter((i) => i.retryId).length })}</p>
            {e && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, e === "errBuildLimit" ? "errBuildLimit" : "pmRetryNone")}</p>}
            <form action={startPostMortemRetry}>
              <input type="hidden" name="attempt" value={attemptId} />
              <button type="submit" className={`${buttonCls} w-full justify-center sm:w-auto`}>
                {t(lang, "pmRetry")}
              </button>
            </form>
            {v.pm.rest > 0 && <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "pmRest", { n: v.pm.rest })}</p>}
          </section>
        </>
      )}
      <Link href={`/attempts/${attemptId}/report`} className={linkCls}>
        {t(lang, "pmBack")}
      </Link>
    </Shell>
  );
}
