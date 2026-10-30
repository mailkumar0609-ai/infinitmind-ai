import { Suspense } from "react";
import Link from "next/link";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { planName, planStatusText } from "@/lib/planText";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { t, tf, type MsgKey } from "@/lib/i18n";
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

  return (
    <Shell nav title={t(lang, "profileTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {profile.username && <>{tf(lang, "usernameShown", { u: profile.username })} · </>}
        {user.email}
      </p>

      {!consent.tracking && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "trackingOff")}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <EditProfileForm
          lang={lang}
          years={targetYearOptions(new Date())}
          displayName={profile.displayName}
          preferredLanguage={profile.preferredLanguage}
          studyStage={profile.studyStage}
          targetYear={profile.targetYear}
        />
      </section>

      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "subscriptionTitle")}</h2>
        <Link
          href="/plans"
          className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] transition-colors hover:border-brand-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-brand-700"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-semibold text-brand-950 dark:text-white">{planName(lang, plan.plan)}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{planStatusText(lang, plan)}</span>
          </span>
          <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
            {t(lang, "managePlan")} →
          </span>
        </Link>
      </section>

      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "changePasswordTitle")}</h2>
        <ChangePasswordForm lang={lang} />
      </section>

      <section className="flex flex-col gap-2 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "remindersTitle")}</h2>
        <p className="text-sm">{t(lang, profile.missionReminders ? "remindersOn" : "remindersOff")}</p>
        <form action={setMissionReminders}>
          <input type="hidden" name="on" value={profile.missionReminders ? "0" : "1"} />
          <button type="submit" className={secondaryButtonCls}>
            {t(lang, profile.missionReminders ? "remindersTurnOff" : "remindersTurnOn")}
          </button>
        </form>
      </section>

      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "consentTitle")}</h2>
        <p className="text-sm">
          {t(lang, CONSENT_TEXT[consent.view])}
          {consent.view === "waiting" && consent.parentEmail ? ` ${consent.parentEmail}.` : ""}
        </p>
        {canResend && <ResendConsentForm lang={lang} parentEmail={consent.parentEmail} />}
      </section>

      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <form action={signOut}>
          <button type="submit" className={secondaryButtonCls}>
            {t(lang, "signOut")}
          </button>
        </form>
      </section>

      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "deleteTitle")}</h2>
        <DeleteAccountForm lang={lang} />
      </section>
    </Shell>
  );
}
