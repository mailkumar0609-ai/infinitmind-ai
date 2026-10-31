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

      <Link href="/colleges" className={`${card} transition-colors hover:border-brand-300 dark:hover:border-brand-700`}>
        <span className="font-semibold text-brand-950 dark:text-white">{t(lang, "collegesTitle")}</span>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "collegesHelp")}</span>
      </Link>

      <Link href="/calendar" className={`${card} transition-colors hover:border-brand-300 dark:hover:border-brand-700`}>
        <span className="font-semibold text-brand-950 dark:text-white">{t(lang, "calTitle")}</span>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "wellHelp")}</span>
      </Link>

      <Link href="/notebook" className={`${card} transition-colors hover:border-brand-300 dark:hover:border-brand-700`}>
        <span className="font-semibold text-brand-950 dark:text-white">{t(lang, "notebookTitle")}</span>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "notebookHelp")}</span>
      </Link>

      <Card title={t(lang, "notificationsTitle")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t(lang, "remindersTitle")}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, profile.missionReminders ? "remindersOn" : "remindersOff")}</span>
          </span>
          <form action={setMissionReminders}>
            <input type="hidden" name="on" value={profile.missionReminders ? "0" : "1"} />
            <button type="submit" className={secondaryButtonCls}>
              {t(lang, profile.missionReminders ? "remindersTurnOff" : "remindersTurnOn")}
            </button>
          </form>
        </div>
      </Card>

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
