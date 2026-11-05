import Link from "next/link";
import { Shell, buttonCls, linkCls } from "@/app/ui";
import { DEMO_FORECAST, DEMO_LESSON, DEMO_PHOTO, DEMO_QUESTION } from "@/config/demo";
import { DemoQuestion } from "./DemoQuestion";

export const metadata = {
  title: "Demo | InfiniteMind AI",
  description: "A short walk through InfiniteMind AI with sample content: photo doubts checked by code, a lesson, a marked question and the topic forecast.",
};

const card = "flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800";
const muted = "text-sm text-zinc-600 dark:text-zinc-400";

export default function DemoPage() {
  return (
    <Shell title="InfiniteMind AI: a short demo" lang="en" wide>
      <p className={muted}>
        Sample content written for this demo. It makes no AI calls, saves nothing and needs no sign-in. The real app uses NCERT and past NEET papers.
      </p>

      <section className={card} aria-labelledby="photo">
        <h2 id="photo" className="font-semibold">
          1. Photo doubt: an answer is shown only when code confirms it
        </h2>
        <p className={muted}>{DEMO_PHOTO.question}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-emerald-600 p-3">
            <h3 className="text-sm font-semibold">Confirmed</h3>
            <p className="text-sm tabular-nums">{DEMO_PHOTO.verified.working}</p>
            <p className="text-sm">
              Exactly one option matches: <strong>({DEMO_PHOTO.verified.matched}) {DEMO_QUESTION.options[DEMO_PHOTO.verified.matched]}</strong>. Shown to the student.
            </p>
          </div>
          <div className="rounded-lg border border-amber-500 p-3">
            <h3 className="text-sm font-semibold">Not confirmed</h3>
            <p className="text-sm tabular-nums">{DEMO_PHOTO.refused.working}</p>
            <p className="text-sm">No option matches. {DEMO_PHOTO.refused.message}</p>
          </div>
        </div>
        <p className={muted}>The app prefers to say “I am not sure” over showing a wrong answer.</p>
      </section>

      <section className={card} aria-labelledby="lesson">
        <h2 id="lesson" className="font-semibold">
          2. A lesson with a check at the end
        </h2>
        <h3 className="text-sm font-semibold">{DEMO_LESSON.title}</h3>
        <ul className="list-disc pl-5 text-sm">
          {DEMO_LESSON.idea.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="text-sm">
          <strong>Common trap.</strong> {DEMO_LESSON.trap}
        </p>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Check yourself: {DEMO_LESSON.check.q}</summary>
          <p className="mt-2">{DEMO_LESSON.check.a}</p>
        </details>
        <p className={muted}>{DEMO_LESSON.ncertRef}</p>
      </section>

      <section className={card} aria-labelledby="practice">
        <h2 id="practice" className="font-semibold">
          3. Practice, marked the NTA way
        </h2>
        <p className={muted}>
          {DEMO_QUESTION.subject}, {DEMO_QUESTION.topic}. Scoring is plain code, never an AI: +4 right, −1 wrong, 0 if skipped.
        </p>
        <DemoQuestion />
      </section>

      <section className={card} aria-labelledby="forecast">
        <h2 id="forecast" className="font-semibold">
          4. What to read first: high-probability topics
        </h2>
        <p className={muted}>
          Tested on NEET 2026, a paper the model never saw. If a student reads only the top 25% of NCERT in our order, this is the share of the paper that falls inside it.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] border-collapse text-sm tabular-nums">
            <thead>
              <tr>
                <th className="border-b border-zinc-200 py-1.5 pr-4 text-left dark:border-zinc-700">Subject</th>
                <th className="border-b border-zinc-200 py-1.5 pr-4 text-left dark:border-zinc-700">Our order</th>
                <th className="border-b border-zinc-200 py-1.5 pr-4 text-left dark:border-zinc-700">Random reading</th>
              </tr>
            </thead>
            <tbody>
              {DEMO_FORECAST.map((f) => (
                <tr key={f.subject}>
                  <td className="border-b border-zinc-100 py-1.5 pr-4 dark:border-zinc-800">{f.subject}</td>
                  <td className="border-b border-zinc-100 py-1.5 pr-4 font-semibold dark:border-zinc-800">{f.ours}%</td>
                  <td className="border-b border-zinc-100 py-1.5 pr-4 dark:border-zinc-800">{f.random}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={muted}>
          These are topics with a high chance of appearing, not a promise about any question. One test year is a small sample.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Link href="/login" className={buttonCls}>
          Try the real app
        </Link>
        <Link href="/privacy" className={`${linkCls} inline-flex min-h-11 items-center`}>
          Privacy
        </Link>
      </div>
    </Shell>
  );
}
