import type { Metadata } from "next";
import { Suspense } from "react";
import { MathText } from "@/app/MathText";
import { QuestionPicture } from "@/app/QuestionPicture";
import { Loading, Shell, buttonCls, dangerButtonCls, inputCls } from "@/app/ui";
import { nextItem, teacherLink, type TeacherItem } from "@/lib/teacherServer";
import { judge } from "../actions";

export const metadata: Metadata = { title: "Check our content", robots: { index: false, follow: false } };
type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ e?: string }> };

/** For one invited teacher: one piece of content, right or wrong. */
export default function TeacherPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Review {...props} />
    </Suspense>
  );
}

async function Review({ params, searchParams }: Props) {
  const [{ code }, { e }] = await Promise.all([params, searchParams]);
  const link = await teacherLink(code);
  if (!link) return <Shell title="This link is no longer open" lang="en"><p className="text-sm">Please ask InfiniteMind AI for a new one.</p></Shell>;
  const { item, done, left } = await nextItem(link);
  return (
    <Shell title={`Thank you, ${link.name}`} lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {done} checked by you, {left} still open. Please read it as strictly as you would a colleague&apos;s notes: facts, formulas, signs, units, and whether a Class 12 student would
        understand it. Stop whenever you like; the link keeps your place.
      </p>
      {!item ? (
        <p className="font-semibold">Everything in your subjects is checked.</p>
      ) : (
        <>
          <Content item={item} />
          <form action={judge} className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
            {(["kind", "id", "hash"] as const).map((k) => <input key={k} type="hidden" name={k} value={item[k]} />)}
            <input type="hidden" name="code" value={code} />
            <label className="flex flex-col gap-1 text-sm font-medium">
              What is wrong? (only if there is a mistake)
              <textarea name="note" rows={3} maxLength={1000} className={inputCls} />
            </label>
            {e && <p className="text-sm text-red-600">{e === "note" ? "Please write in a few words what is wrong." : "This could not be saved: the text has changed or today's limit is reached."}</p>}
            <div className="flex flex-wrap gap-3">
              <button name="verdict" value="ok" className={buttonCls}>No mistake</button>
              <button name="verdict" value="problem" className={dangerButtonCls}>There is a mistake</button>
            </div>
          </form>
        </>
      )}
    </Shell>
  );
}

function Content({ item }: { item: TeacherItem }) {
  if (item.kind === "explanation")
    return (
      <section className="flex flex-col gap-3">
        {item.picture && <QuestionPicture src={item.picture} whole={item.whole} alt="The question" />}
        {item.stem && <MathText className="font-medium">{item.stem}</MathText>}
        {item.options.map((o) => <MathText key={o.label} className="text-sm">{`(${o.label}) ${o.text}`}</MathText>)}
        <p className="text-sm font-semibold">Official answer: {item.answer}</p>
        <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
          <MathText className="leading-relaxed">{item.body}</MathText>
        </div>
      </section>
    );
  const n = item.note;
  const list = (xs: string[]) => <ul className="list-disc pl-5 text-sm leading-relaxed">{xs.map((x) => <li key={x}><MathText>{x}</MathText></li>)}</ul>;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">JEE notes: {item.chapter}</h2>
      <MathText className="text-sm">{n.asks}</MathText>
      {n.ideas.map((i) => <div key={i.h}><h3 className="font-semibold">{i.h}</h3>{list(i.p)}</div>)}
      <h3 className="font-semibold">When you see … do this</h3>
      {list(n.spot.map(([a, b]) => `**${a}** ${b}`))}
      <h3 className="font-semibold">Traps</h3>
      {list(n.traps)}
      <h3 className="font-semibold">Practice questions</h3>
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
        {n.practice.map((p) => (
          <li key={p.id}>
            <MathText>{p.q}</MathText>
            {p.options?.map((o, i) => <MathText key={o}>{`(${"ABCD"[i]}) ${o}`}</MathText>)}
            <p className="font-semibold">Answer: {Array.isArray(p.key) ? [...new Set(p.key)].join(" to ") : p.key}</p>
            <MathText>{p.sol}</MathText>
          </li>
        ))}
      </ol>
    </section>
  );
}
