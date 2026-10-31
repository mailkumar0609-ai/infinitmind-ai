import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPublicTopics, SUBJECT_LABEL } from "@/lib/publicTopics";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";
import { LegalLinks } from "@/app/LegalView";

type P = Promise<{ chapterId: string }>;

export default function TopicPage({ params }: { params: P }) {
  return (
    <Suspense fallback={<Loading />}>
      <Topic params={params} />
    </Suspense>
  );
}

async function Topic({ params }: { params: P }) {
  await connection(); // chapter ids are not known at build time: render per request (the data itself is cached)
  const topics = await getPublicTopics();
  const { chapterId } = await params;
  const t = topics.find((x) => x.id === chapterId);
  if (!t) notFound();
  const same = topics.filter((x) => x.subject === t.subject && x.id !== t.id).sort((a, b) => b.questions - a.questions).slice(0, 5);
  return (
    <Shell title={t.name} lang="en">
      {/* React hoists these into <head>; generateMetadata cannot read the cached topics before the shell. */}
      <title>{`${t.name}: NEET ${SUBJECT_LABEL[t.subject]} Class ${t.ncertClass} questions`}</title>
      <meta name="description" content={`${t.questions} NEET and AIPMT questions came from ${t.name} (${SUBJECT_LABEL[t.subject]}, NCERT Class ${t.ncertClass}). Practise it free on InfiniteMind AI.`} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {SUBJECT_LABEL[t.subject]} · NCERT Class {t.ncertClass}, chapter {t.chapterNo}
      </p>
      <p>
        {t.questions > 0
          ? `${t.questions} NEET and AIPMT questions in our record came from this chapter, across ${t.years} exam years (${t.firstYear} to ${t.lastYear}).`
          : "No past-paper questions are matched to this chapter yet."}
      </p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Chapters asked often are high-probability topics. This is a pattern from past papers, not a promise about the next paper.
      </p>
      <Link href="/signup" className={`${buttonCls} self-start`}>
        Practise this chapter free
      </Link>
      {same.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="font-semibold">Other {SUBJECT_LABEL[t.subject]} chapters</h2>
          <ul className="text-sm">
            {same.map((x) => (
              <li key={x.id}>
                <Link href={`/topics/${x.id}`} className={linkCls}>
                  {x.name}
                </Link>{" "}
                <span className="text-zinc-500">({x.questions})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <LegalLinks />
    </Shell>
  );
}
