import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXAM_SUBJECTS } from "@/config/neetPattern";
import { JEE_NOTES } from "@/content/jee";
import { requireStudent } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { getAdvancedCounts, getBuilderChapters } from "@/lib/tests/builder";
import { Shell, linkCls } from "@/app/ui";

export const metadata = { title: "JEE notes" };

export default function NotesPage() {
  return (
    <Suspense fallback={<main className="p-6 text-sm">…</main>}>
      <Notes />
    </Suspense>
  );
}

async function Notes() {
  const { profile } = await requireStudent("/notes");
  if (profile.exam === "neet") redirect("/ncert");
  const lang = profile.preferredLanguage;
  const [chapters, advanced] = await Promise.all([getBuilderChapters(lang, "jee-main"), getAdvancedCounts()]);
  const of = new Map(chapters.map((c) => [c.id, c]));
  const asked = (id: string) => (of.get(id)?.available ?? 0) + (advanced[id] ?? 0);
  return (
    <Shell nav title={t(lang, "jnTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jnHelp")}</p>
      {EXAM_SUBJECTS["jee-main"].map((s) => (
        <section key={s} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, s)}</h2>
          <ul className="flex flex-col gap-2">
            {JEE_NOTES.filter((n) => of.get(n.chapterId)?.subject === s).sort((a, b) => asked(b.chapterId) - asked(a.chapterId)).map((n) => (
              <li key={n.chapterId} className="flex flex-col gap-0.5 rounded-2xl border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
                <Link href={`/notes/${n.chapterId}`} className={linkCls}>
                  {of.get(n.chapterId)!.name}
                </Link>
                <span className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jnCount", { q: n.practice.length, n: asked(n.chapterId) })}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jnMore")}</p>
    </Shell>
  );
}
