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
import { prepChoice } from "@/config/neetPattern";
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

      {profile.exam === "neet" && <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "studyToolsTitle")}</h2>
        <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {[
            { href: "/colleges", title: "collegesTitle", help: "collegesHelp", icon: "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" },
            { href: "/calendar", title: "calTitle", help: "wellHelp", icon: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" },
            { href: "/notebook", title: "notebookTitle", help: "notebookHelp", icon: "M6 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M10 8h5M10 12h5" },
          ].map((tool) => (
            <li key={tool.href} className="min-w-0">
              <Link
                href={tool.href}
                className="group relative flex h-full flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3 shadow-[0_1px_3px_rgba(14,20,64,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[0_8px_20px_rgba(14,20,64,0.10)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-brand-700 sm:p-4"
              >
                <span className="absolute right-2 top-2 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                  {t(lang, "newBadge")}
                </span>
                <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={tool.icon} />
                  </svg>
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-sm font-semibold leading-tight text-brand-950 sm:text-base dark:text-white">{t(lang, tool.title as MsgKey)}</span>
                  <span className="hidden text-sm leading-snug text-zinc-600 sm:block dark:text-zinc-400">{t(lang, tool.help as MsgKey)}</span>
                </span>
                <span className="mt-auto inline-flex items-center justify-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors group-hover:bg-brand-700 dark:bg-brand-500 dark:group-hover:bg-brand-400 sm:text-sm">
                  {t(lang, "openTool")}
                  <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>}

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
          exam={prepChoice(profile.exam, profile.jeeGoal)}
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

      <Link href="/class" className={`${secondaryButtonCls} min-h-11 w-full`}>
        {t(lang, "classesLink")}
      </Link>

      <form action={signOut}>
        <button type="submit" className={`${secondaryButtonCls} min-h-11 w-full`}>
          {t(lang, "signOut")}
        </button>
      </form>

      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-semibold">{t(lang, "exportTitle")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "exportHelp")}</p>
        <a href="/api/me/export" download className={`${secondaryButtonCls} mt-1 w-full sm:w-auto sm:self-start`}>
          <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M5 21h14" />
          </svg>
          {t(lang, "exportButton")}
        </a>
      </section>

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
