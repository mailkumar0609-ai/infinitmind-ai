import { Suspense } from "react";
import { JeeNotebook } from "@/app/jee/JeeNotebook";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getNotebook, NOTEBOOK_LIMIT } from "@/lib/notebook";
import { t, tf } from "@/lib/i18n";
import { SUBJECTS } from "@/config/neetPattern";
import { TRAP_LABEL } from "@/lib/questionTags";
import { Shell, Loading, linkCls } from "@/app/ui";
import { getPracticeState } from "@/lib/practiceServer";
import { PracticeForYou } from "@/app/(student)/today/PracticeForYou";

export default function NotebookPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Notebook />
    </Suspense>
  );
}

async function Notebook() {
  const { user, profile } = await requireStudent("/notebook");
  if (profile.exam === "jee-main") return <JeeNotebook studentId={user.id} profile={profile} />;
  const lang = profile.preferredLanguage;
  const items = await getNotebook(user.id);
  const tracking = (await getConsentState(profile)).tracking;
  const practice = tracking ? await getPracticeState(user.id, lang) : null;
  const bySubject = SUBJECTS.map((s) => ({ s, list: items.filter((i) => i.subject === s) })).filter((g) => g.list.length > 0);

  return (
    <Shell nav title={t(lang, "notebookTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "notebookHelp")}</p>
      {practice && <PracticeForYou lang={lang} state={practice} showWeak={false} />}
      {items.length === 0 ? (
        <p className="text-sm">
          {t(lang, "notebookEmpty")}{" "}
          <Link href="/tests" className={linkCls}>
            {t(lang, "notebookStart")}
          </Link>
        </p>
      ) : (
        <>
          <p className="text-sm font-medium">{tf(lang, "notebookCount", { n: items.length, max: NOTEBOOK_LIMIT })}</p>
          {bySubject.map((g) => (
            <section key={g.s} className="flex flex-col gap-3">
              <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, g.s)}</h2>
              <ol className="flex flex-col gap-3">
                {g.list.map((i) => (
                  <li key={`${i.attemptId}-${i.questionId}`} className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                    {i.traps.length > 0 && (
                      <p className="flex flex-wrap gap-2">
                        {i.traps.map((tag) => (
                          <span key={tag} className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                            {TRAP_LABEL[tag]}
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="whitespace-pre-line text-sm">{(lang === "hi" && i.stemHi) || i.stem}</p>
                    <p className="text-sm">
                      {t(lang, "notebookYours")}: <strong>({i.chosen})</strong> · {t(lang, "notebookRight")}: <strong>({i.answer})</strong>
                    </p>
                    <Link href={`/attempts/${i.attemptId}/report`} className={`${linkCls} self-start`}>
                      {t(lang, "notebookOpenReport")} · {i.testTitle}
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
    </Shell>
  );
}
