import { Suspense } from "react";
import Link from "next/link";
import { Loading, Shell, linkCls } from "@/app/ui";
import { predictionRecord } from "@/lib/realResultsServer";

export const metadata = { title: "Score prediction record | InfiniteMind AI", description: "How often the predicted score range held the real exam result, updated from students' own results." };
const NAME: Record<string, string> = { neet: "NEET", "jee-main": "JEE Main", "jee-advanced": "JEE Advanced" };

export default function PredictionRecordPage() {
  return (
    <Shell title="Score prediction record" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        The app shows a likely score as a range that should hold the real score 9 times in 10. After the exam, students can type in their official score. This page counts how often the
        range was right. It shows numbers only, never a person.
      </p>
      <Suspense fallback={<Loading />}>
        <Rows />
      </Suspense>
      <section className="flex flex-col gap-2 text-sm leading-relaxed">
        <h2 className="text-lg font-semibold">What we tested so far</h2>
        <p>
          Without real results we can only test the arithmetic. We made up thousands of students whose true ability was known, let them practise, and then let them sit an exam. On 2 January
          2027 this showed that our range was too narrow: it held 82 in 100 exam scores instead of 90, and only 62 when the exam was a little harder than practice. We made it wider. It now
          holds more than 90 in 100, and about 88 in 100 when the exam is a little harder.
        </p>
        <p>If the real exam is much harder than your practice, or if you practise only easy chapters, your real score will be lower than the range. A full mock test is the best practice for it.</p>
        <p>Real students can behave differently from made-up ones. Only the table above can show that.</p>
      </section>
      <p className="text-sm">
        <Link href="/forecast-record" className={linkCls}>Forecast track record</Link>
      </p>
    </Shell>
  );
}

async function Rows() {
  const rows = await predictionRecord();
  if (!rows) return <p className="text-sm">The results could not be loaded just now.</p>;
  const total = rows.reduce((n, r) => n + Number(r.results), 0);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Real results</h2>
      {total === 0 && <p className="text-sm">No student has entered a real result yet, so our predictions are not proven on real exams.</p>}
      <ul className="flex flex-col gap-2 text-sm">
        {rows.map((r) => (
          <li key={r.exam}>
            <span className="font-semibold">{NAME[r.exam]}:</span>{" "}
            {r.inside === null
              ? `${r.results} result${Number(r.results) === 1 ? "" : "s"} so far. We show the share from 10 on.`
              : `${Math.round((100 * r.inside) / r.results)}% of ${r.results} real scores were inside the range, ${r.above} above it, ${r.below} below it. On average the real score was ${Math.abs(Number(r.mean_gap))} marks ${Number(r.mean_gap) >= 0 ? "higher" : "lower"} than the middle of the range.`}
          </li>
        ))}
      </ul>
    </section>
  );
}
