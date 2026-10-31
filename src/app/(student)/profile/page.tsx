import { Suspense } from "react";
import Link from "next/link";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { planName, planStatusText } from "@/lib/planText";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, type MsgKey } from "@/lib/i18n";
import { ChangePasswordForm } from "@/app/setup-login/CredForms";
import { targetYearOptions } from "@/lib/validation/profile";
import type { ConsentView } from "@/lib/consent";
import { Shell, Loading, secondaryButtonCls } from "@/app/ui";
import { signOut } from "@/app/login/actions";
import { DeleteAccountForm, EditProfileForm, ResendConsentForm } from "./ProfileForms";
import { setMissionReminders } from "./actions";

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Profile />
    </Suspense>
  );
}

const CONSENT_TEXT: Record<ConsentView, MsgKey> = {
  not_needed: "consentNotNeeded",
  granted: "consentGranted",
  waiting: "consentWaiting",
  expired: "consentExpired",
  declined: "consentDeclined",
  withdrawn: "consentWithdrawn",
  not_requested: "consentNotRequested",
};

async function Profile() {
  const { user, profile } = await requireStudent("/profile");
  const lang = profile.preferredLanguage;
  const plan = await getPlanState(await getSupabaseServer(), user.id);
  const consent = await getConsentState(profile);
  const canResend = profile.isMinor === true && consent.view !== "granted";

  const name = profile.displayName || user.email?.split("@")[0] || "";
  const initial = (name.trim()[0] ?? "?").toUpperCase();

  return (
    <Shell nav title={t(lang, "profileTitle")} lang={lang}>
      <section className={`${card} flex-row items-center gap-4`}>
        <span
          aria-hidden
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xl font-bold text-white dark:bg-brand-500"
        >
          {initial}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-lg font-semibold text-brand-950 dark:text-white">{name}</span>
          {profile.username && <span className="truncate text-sm text-zinc-600 dark:text-zinc-400">@{profile.username}</span>}
          <span className="truncate text-sm text-zinc-500">{user.email}</span>
        </span>
        <span className="ml-auto shrink-0 self-start rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
          {planName(lang, plan.plan)}
        </span>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "studyToolsTitle")}</h2>
        <ul className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { href: "/colleges", title: "collegesTitle", help: "collegesHelp" },
            { href: "/calendar", title: "calTitle", help: "wellHelp" },
            { href: "/notebook", title: "notebookTitle", help: "notebookHelp" },
          ].map((tool) => (
            <li key={tool.href} className="min-w-0">
              <Link
                href={tool.href}
                className="group flex h-full flex-col gap-2 rounded-2xl border border-brand-200 bg-white p-3 shadow-[0_2px_8px_rgba(14,20,64,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-[0_6px_16px_rgba(14,20,64,0.12)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-brand-800 dark:bg-zinc-900 dark:hover:border-brand-400 sm:p-4"
              >
                <span className="flex flex-col items-start gap-1.5">
                  <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white sm:text-xs">{t(lang, "newBadge")}</span>
                  <span className="text-sm font-semibold leading-tight text-brand-950 sm:text-base dark:text-white">{t(lang, tool.title as MsgKey)}</span>
                </span>
                <span className="hidden text-sm leading-snug text-zinc-600 sm:block dark:text-zinc-400">{t(lang, tool.help as MsgKey)}</span>
                <span className="mt-auto flex items-center justify-between gap-1 pt-1 text-xs font-semibold text-brand-700 sm:text-sm dark:text-brand-300">
                  <span>{t(lang, "openTool")}</span>
                  <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {!consent.tracking && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "trackingOff")}
        </p>
      )}

      <Card title={t(lang, "personalTitle")}>
        <EditProfileForm
          lang={lang}
          years={targetYearOptions(new Date())}
          displayName={profile.displayName}
          preferredLanguage={profile.preferredLanguage}
          studyStage={profile.studyStage}
          targetYear={profile.targetYear}
        />
      </Card>

      <Card title={t(lang, "subscriptionTitle")}>
        <Link
          href="/plans"
          className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 p-4 transition-colors hover:border-brand-300 dark:border-zinc-700 dark:hover:border-brand-700"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold text-brand-950 dark:text-white">{planName(lang, plan.plan)}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{planStatusText(lang, plan)}</span>
          </span>
          <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
            {t(lang, "managePlan")} →
          </span>
        </Link>
      </Card>

      <Card title={t(lang, "securityTitle")} help={t(lang, "securityHelp")}>
        <ChangePasswordForm lang={lang} />
      </Card>

      <section className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="flex items-center gap-2 font-semibold text-brand-950 dark:text-white">
              {t(lang, "remindersTitle")}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${profile.missionReminders ? "bg-emerald-600 text-white" : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"}`}>
                {t(lang, profile.missionReminders ? "statusOn" : "statusOff")}
              </span>
            </h2>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, profile.missionReminders ? "remindersOn" : "remindersOff")}</p>
          </div>
          <form action={setMissionReminders}>
            <input type="hidden" name="on" value={profile.missionReminders ? "0" : "1"} />
            <button type="submit" className={secondaryButtonCls}>
              {t(lang, profile.missionReminders ? "remindersTurnOff" : "remindersTurnOn")}
            </button>
          </form>
        </div>
      </section>

      {profile.isMinor === true && (
        <Card title={t(lang, "consentTitle")}>
          <p className="text-sm">
            {t(lang, CONSENT_TEXT[consent.view])}
            {consent.view === "waiting" && consent.parentEmail ? ` ${consent.parentEmail}.` : ""}
          </p>
          {canResend && <ResendConsentForm lang={lang} parentEmail={consent.parentEmail} />}
        </Card>
      )}

      <form action={signOut}>
        <button type="submit" className={`${secondaryButtonCls} min-h-11 w-full`}>
          {t(lang, "signOut")}
        </button>
      </form>

      <section className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/40 p-5 dark:border-red-900/60 dark:bg-red-950/20">
        <h2 className="font-semibold text-red-800 dark:text-red-300">{t(lang, "deleteTitle")}</h2>
        <DeleteAccountForm lang={lang} />
      </section>
    </Shell>
  );
}

const card = "flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";

function Card({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-brand-950 dark:text-white">{title}</h2>
        {help && <p className="text-sm text-zinc-600 dark:text-zinc-400">{help}</p>}
      </div>
      {children}
    </section>
  );
}
