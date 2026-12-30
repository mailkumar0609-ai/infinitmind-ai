import Link from "next/link";
import { EXAM_SUBJECTS } from "@/config/neetPattern";
import { getConsentState, type StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { givenText, keyText } from "@/lib/jee/answers";
import { getJeeMistakes } from "@/lib/jee/server";
import { getPracticeState } from "@/lib/practiceServer";
import { PracticeForYou } from "@/app/(student)/today/PracticeForYou";
import { QuestionPicture } from "@/app/QuestionPicture";
import { Shell, linkCls } from "@/app/ui";

/** Mistake notebook of a JEE student: the official question, their answer, the official key; answers stay folded for a second try. */
export async function JeeNotebook({ studentId, profile }: { studentId: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const { tracking } = await getConsentState(profile);
  const [items, practice] = await Promise.all([getJeeMistakes(studentId, lang), tracking ? getPracticeState(studentId, lang, new Date(), "jee-main") : null]);
  return (
    <Shell nav title={t(lang, "notebookTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jeeNotebookHelp")}</p>
      {practice && <PracticeForYou lang={lang} state={practice} showWeak={false} />}
      {items.length === 0 && (
        <p className="text-sm">
          {t(lang, "notebookEmpty")}{" "}
          <Link href="/tests" className={linkCls}>
            {t(lang, "notebookStart")}
          </Link>
        </p>
      )}
      {EXAM_SUBJECTS["jee-main"].map((s) => {
        const list = items.filter((i) => i.subject === s);
        if (!list.length) return null;
        return (
          <section key={s} className="flex min-w-0 flex-col gap-3">
            <h2 className="font-semibold text-brand-950 dark:text-white">
              {t(lang, s)} ({list.length})
            </h2>
            <ol className="flex min-w-0 flex-col gap-3">
              {list.map((i) => (
                <li key={i.result.questionId} className="flex min-w-0 flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                  {i.picture ? <QuestionPicture src={`/${i.picture.replace(/^\/+/, "")}`} whole alt={t(lang, "pictureQuestionAlt")} /> : <p className="whitespace-pre-line text-sm">{i.stem}</p>}
                  <details className="text-sm">
                    <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-700 dark:text-brand-300">{t(lang, "jeeShowAnswer")}</summary>
                    <p>
                      {t(lang, "notebookYours")}: <strong>{givenText(i.result) ?? t(lang, "noAnswer")}</strong> · {t(lang, "notebookRight")}: <strong>{keyText(i.result, t(lang, "orWord"))}</strong>
                      {i.result.partial && ` · ${tf(lang, "jeePartial", { m: i.result.marks })}`}
                    </p>
                  </details>
                  <Link href={`/attempts/${i.attemptId}/report`} className={`${linkCls} self-start text-sm`}>
                    {t(lang, "notebookOpenReport")} · {i.testTitle}
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </Shell>
  );
}
