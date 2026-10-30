import { Suspense } from "react";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState, getUsage } from "@/lib/planServer";
import { AI_KINDS, daysLeft, suggestPlan } from "@/lib/plans";
import { PLANS, PLAN_IDS, PLAN_RANK, REFUND_DAYS, SUPPORT_EMAIL } from "@/config/plans";
import { examYearFor } from "@/config/tracks";
import { razorpayConfigured } from "@/lib/razorpay";
import { BuyButtons } from "./BuyButtons";
import type { AiKind } from "@/config/content";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";

const card = "flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:bg-zinc-900";
const USAGE_LABEL: Record<AiKind, MsgKey> = { tutor: "usageTutor", explain: "usageExplain", agent: "usageAgent" };
const planName = (lang: Lang, id: string) => t(lang, `planName_${id}` as MsgKey);
const inr = (n: number) => n.toLocaleString("en-IN");

export default function PlansPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Plans />
    </Suspense>
  );
}

async function Plans() {
  const { user, profile } = await requireStudent("/plans");
  const lang = profile.preferredLanguage;
  const db = await getSupabaseServer();
  const now = new Date();
  const [state, usage] = await Promise.all([getPlanState(db, user.id, now), getUsage(db, user.id, now)]);
  const spec = PLANS[state.plan];
  const payable = razorpayConfigured();
  const examYear = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  // A lower plan cannot be bought while a higher paid plan runs (src/lib/payments.ts).
  const canBuy = (id: "plus" | "pro") => payable && !(state.source === "paid" && PLAN_RANK[state.plan] > PLAN_RANK[id]);
  const status =
    state.source === "trial" && state.until
      ? tf(lang, "planTrial", { n: daysLeft(state.until, now) })
      : state.source === "paid" && state.until
        ? tf(lang, "planPaidUntil", {
            d: state.until.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
          })
        : "";

  return (
    <Shell nav title={t(lang, "plansTitle")} lang={lang}>
      <section className={`${card} border-zinc-200 dark:border-zinc-800`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xl font-bold tracking-tight text-brand-950 dark:text-white">{planName(lang, state.plan)}</p>
          {status && <p className="text-sm text-zinc-600 dark:text-zinc-400">{status}</p>}
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">{t(lang, "usageTitle")}</h2>
          <ul className="flex flex-col gap-3">
            {AI_KINDS.map((k) => {
              const limit = spec.limits[k];
              const used = Math.min(usage.today[k], limit);
              return (
                <li key={k} className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{t(lang, USAGE_LABEL[k])}</span>
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {limit > 0 ? tf(lang, "usageOf", { u: used, l: limit }) : t(lang, "usageNotIncluded")}
                    </span>
                  </div>
                  {limit > 0 && (
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div className="h-2 rounded-full bg-brand-600 dark:bg-brand-400" style={{ width: `${Math.round((used / limit) * 100)}%` }} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-zinc-500">{t(lang, "usageResets")}</p>
        </div>
      </section>

      {usage.activeDays >= 3 && (
        <section className={`${card} border-zinc-200 dark:border-zinc-800`}>
          <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "suggestTitle")}</h2>
          <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
            {tf(lang, "suggestText", {
              d: usage.activeDays,
              n: Math.round(usage.avg.tutor * 10) / 10,
              plan: planName(lang, suggestPlan(usage.avg)),
            })}
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "plansCompare")}</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {PLAN_IDS.map((id) => {
            const p = PLANS[id];
            const current = id === state.plan;
            return (
              <li key={id} className={`${card} ${current ? "border-brand-500 ring-1 ring-brand-500" : "border-zinc-200 dark:border-zinc-800"}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-lg font-bold text-brand-950 dark:text-white">{planName(lang, id)}</p>
                  {current && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
                      {t(lang, "planCurrent")}
                    </span>
                  )}
                </div>
                <p className="font-semibold">
                  {p.tillNeetInr === null ? "₹0" : tf(lang, "planPrice", { m: inr(p.monthlyInr), y: inr(p.tillNeetInr) })}
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {tf(lang, "planPerDay", { t: p.limits.tutor, e: p.limits.explain, a: p.limits.agent })}
                </p>
                {id !== "free" && canBuy(id) && (
                  <BuyButtons
                    lang={lang}
                    plan={id}
                    neetLabel={tf(lang, "buyNeet", { y: inr(p.tillNeetInr ?? 0), year: examYear })}
                    monthLabel={tf(lang, "buyMonth", { m: inr(p.monthlyInr) })}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "planFreeNote")}</p>
        {payable ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "payTerms", { d: REFUND_DAYS, email: SUPPORT_EMAIL })}</p>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "paymentsSoon")}</p>
        )}
      </section>
    </Shell>
  );
}
