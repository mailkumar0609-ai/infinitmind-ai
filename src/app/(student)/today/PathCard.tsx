import Link from "next/link";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { PathStep } from "@/lib/agents/teacher";
import { buttonCls } from "@/app/ui";

const CHIP: Record<string, string> = {
  learn: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300",
  practice: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  prove: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-300",
  retain: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
};

/** Teaching Engine: root cause → target, each chapter with its stage, and one clear next step. */
export function PathCard({ lang, path }: { lang: Lang; path: { root: string | null; steps: (PathStep & { name: string })[] } }) {
  const first = path.steps.find((s) => s.stage !== "retain") ?? path.steps[0];
  const href = first.stage === "learn" ? `/ncert/read/${first.chapterId}` : `/tests/new?chapter=${first.chapterId}`;
  const target = path.steps[path.steps.length - 1];
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "pathTitle")}</h2>
      <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
        {path.root ? tf(lang, "pathRoot", { root: path.steps[0].name, target: target.name }) : tf(lang, "pathDirect", { target: target.name })}
      </p>
      <ol className="flex flex-col gap-2">
        {path.steps.map((s) => (
          <li key={s.chapterId} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-zinc-800/60">
            <span className="min-w-0 text-sm">
              {s.name}
              {s.mastery !== null && <span className="text-zinc-500 dark:text-zinc-400"> · {Math.round(100 * s.mastery)}%</span>}
            </span>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${CHIP[s.stage]}`}>{t(lang, `stage_${s.stage}` as MsgKey)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, `stageHelp_${first.stage}` as MsgKey)}</p>
      <Link href={href} className={`${buttonCls} self-start`}>
        {tf(lang, "pathStart", { name: first.name })}
      </Link>
    </section>
  );
}
