import { Suspense } from "react";
import Link from "next/link";
import { getPublicTopics, SUBJECT_LABEL } from "@/lib/publicTopics";
import { SUBJECTS } from "@/config/neetPattern";
import { Shell, Loading, buttonCls } from "@/app/ui";
import { LegalLinks } from "@/app/LegalView";

export const metadata = {
  title: "NEET UG chapters and how often they were asked",
  description: "Every NEET UG chapter of Physics, Chemistry, Botany and Zoology with the number of past NEET/AIPMT questions asked from it.",
};

export default function TopicsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Topics />
    </Suspense>
  );
}

async function Topics() {
  const topics = await getPublicTopics();
  return (
    <Shell title="NEET UG chapters" lang="en">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        How many NEET and AIPMT questions came from each NCERT chapter, from the official papers. Past patterns show
        high-probability topics; they do not promise which questions will come.
      </p>
      {SUBJECTS.map((s) => (
        <section key={s} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{SUBJECT_LABEL[s]}</h2>
          <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {topics
              .filter((t) => t.subject === s)
              .map((t) => (
                <li key={t.id}>
                  <Link href={`/topics/${t.id}`} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-brand-700">
                    <span>
                      <span className="text-zinc-500">Class {t.ncertClass} · </span>
                      {t.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-zinc-500">{t.questions} questions</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <Link href="/signup" className={`${buttonCls} self-start`}>
        Practise free
      </Link>
      <LegalLinks />
    </Shell>
  );
}
