import Link from "next/link";
import { JEE_ADVANCED_MOCK } from "@/config/neetPattern";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { AdvancedPrediction } from "@/lib/jee/advancedPredict";
import { Shell, buttonCls, linkCls } from "@/app/ui";

const LIST: Record<string, MsgKey> = { crl: "jaListCrl", obc: "jaListObc", sc: "jaListSc" };
const CHANCE: Record<string, MsgKey> = { likely: "jaLikely", possible: "jaPossible", no: "jaNotLikely" };
const h2 = "text-lg font-semibold text-brand-950 dark:text-white";

/** Likely JEE Advanced score (both papers, out of 360) and the official qualifying percentages next to it. Always a range. */
export function AdvancedPredict({ lang, p, real }: { lang: Lang; p: AdvancedPrediction; real?: React.ReactNode }) {
  const { year, lists } = JEE_ADVANCED_MOCK.qualify;
  return (
    <Shell nav title={t(lang, "jaPredictTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jaPredictHelp")}</p>
      {p.enoughData ? (
        <section className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
          <p className="text-3xl font-semibold tabular-nums">
            {p.low} – {p.high}
            <span className="text-base font-normal text-zinc-600 dark:text-zinc-400"> / {p.maxScore}</span>
          </p>
          <p className="text-sm">{tf(lang, "predictMid", { s: p.score! })}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jaPredictBasis", { n: p.questions })}</p>
        </section>
      ) : (
        <div className="flex flex-col gap-3 rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">
          <p>{tf(lang, "jaPredictNeed", { n: p.needed })}</p>
          <Link href="/mock#advanced" className={`${buttonCls} self-start`}>
            {t(lang, "jaPlanPapers")}
          </Link>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h2 className={h2}>{t(lang, "predictPartsTitle")}</h2>
        <ul className="flex flex-col gap-1 text-sm tabular-nums">
          {p.subjects.map((s) => (
            <li key={s.subject}>{s.percent === null ? tf(lang, "jaPartNeed", { s: t(lang, s.subject), n: s.needed }) : tf(lang, "jaPartRow", { s: t(lang, s.subject), p: s.percent })}</li>
          ))}
        </ul>
      </section>
      {p.lists.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <h2 className={h2}>{tf(lang, "jaQualify", { y: year })}</h2>
          <ul className="flex flex-col gap-1">
            {p.lists.map((l) => {
              const rule = lists.find((x) => x.id === l.id)!;
              return (
                <li key={l.id}>
                  <span className={l.chance === "likely" ? "font-medium text-emerald-700 dark:text-emerald-400" : "font-medium"}>{t(lang, CHANCE[l.chance])}</span> · {t(lang, LIST[l.id])}: {tf(lang, "jaRule", { t: rule.total, s: rule.subject })}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jaQualifyNote")}</p>
        </section>
      )}
      <Link href="/coverage" className={linkCls}>
        {t(lang, "jeeChancesTitle")}
      </Link>
      {real}
    </Shell>
  );
}
