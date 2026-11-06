import Link from "next/link";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { CoordinatorView } from "@/lib/agent/coordinatorServer";
import { secondaryButtonCls } from "@/app/ui";
import { decidePlanChange } from "./coordinatorActions";
import { TalkBox } from "./TalkBox";

const day = (lang: Lang, iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** One plan change in the student's words. */
function changeText(lang: Lang, a: CoordinatorView["adjustments"][number], names: Record<string, string>): string {
  const p = a.params as { size?: number; chapterIds?: string[]; why?: string; date?: string; target?: number };
  switch (a.kind) {
    case "light_days":
      return tf(lang, "coChLight", { n: p.size ?? 10, d: day(lang, a.endsOn) });
    case "focus_chapters":
      return tf(lang, "coChFocus", { c: (p.chapterIds ?? []).map((id) => names[id] ?? id).join(", "), d: day(lang, a.endsOn) });
    case "pause":
      return tf(lang, "coChPause", { w: t(lang, `coWhy_${p.why ?? "other"}` as MsgKey), f: day(lang, a.startsOn), d: day(lang, a.endsOn) });
    case "extra_mock":
      return tf(lang, "coChMock", { d: day(lang, p.date ?? a.startsOn) });
    default:
      return tf(lang, "coChTarget", { t: p.target ?? 0 });
  }
}

/**
 * The AI coordinator on Today: what it noticed and changed, changes waiting for the student (accept / not now),
 * active changes (undo), and a box to tell it about exams, illness or a bad week.
 */
export function CoordinatorCard({ lang, view }: { lang: Lang; view: CoordinatorView }) {
  const last = view.messages[0];
  const waiting = view.adjustments.filter((a) => a.status === "pending");
  const active = view.adjustments.filter((a) => a.status === "active");
  return (
    <section id="coordinator" className="scroll-mt-20 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-5 dark:border-violet-900 dark:bg-violet-950/40">
      <h2 className="text-lg font-semibold text-violet-950 dark:text-violet-100">{t(lang, "coTitle")}</h2>
      {last ? (
        <div className="flex flex-col gap-1">
          {last.studentText && <p className="text-xs text-violet-900/70 dark:text-violet-200/70">{tf(lang, "coYouSaid", { s: last.studentText.replace(/^["“'\s]+|["”'\s]+$/g, "") })}</p>}
          <p className="whitespace-pre-line text-sm leading-relaxed text-violet-950 dark:text-violet-100">
            {last.body ?? tf(lang, (last.msgKey ?? "coHeard") as MsgKey, last.vars)}
          </p>
        </div>
      ) : (
        <p className="text-sm text-violet-950 dark:text-violet-100">{t(lang, "coIntro")}</p>
      )}

      {waiting.length > 0 && (
        <ul className="flex flex-col gap-2">
          {waiting.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-xl bg-white p-3 dark:bg-zinc-900">
              <p className="text-sm font-medium">{changeText(lang, a, view.chapterNames)}</p>
              {/\s/.test(a.reason) && <p className="text-xs text-zinc-600 dark:text-zinc-400">{a.reason}</p>}
              <form action={decidePlanChange} className="flex gap-2">
                <input type="hidden" name="id" value={a.id} />
                <button name="action" value="accept" className="rounded-full bg-violet-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-violet-800">
                  {t(lang, "coAccept")}
                </button>
                <button name="action" value="decline" className={secondaryButtonCls}>
                  {t(lang, "coDecline")}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {active.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-violet-900 dark:text-violet-200">{t(lang, "coActive")}</p>
          <ul className="flex flex-col gap-1">
            {active.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 text-sm text-violet-950 dark:text-violet-100">
                <span>{changeText(lang, a, view.chapterNames)}</span>
                <form action={decidePlanChange}>
                  <input type="hidden" name="id" value={a.id} />
                  <button name="action" value="undo" className="text-xs font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
                    {t(lang, "coUndo")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TalkBox lang={lang} />
      <Link href="/coordinator-record" className="text-xs font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
        {t(lang, "coEvidence")}
      </Link>
    </section>
  );
}
