"use client";

import { PREP_CHOICES, PREP_NAMES, type PrepChoice } from "@/config/neetPattern";
import { useActionState } from "react";
import { deleteAccount, resendConsent, updateProfile, type FormState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { inputCls, buttonCls, secondaryButtonCls, dangerButtonCls, ErrorText } from "@/app/ui";

const empty: FormState = { error: null, done: null };

function Done({ lang, done }: { lang: Lang; done: FormState["done"] }) {
  return done ? <p className="text-sm text-emerald-700 dark:text-emerald-400">{t(lang, done)}</p> : null;
}

export function EditProfileForm(props: {
  lang: Lang;
  years: number[];
  displayName: string | null;
  preferredLanguage: Lang;
  studyStage: string | null;
  targetYear: number | null;
  exam: PrepChoice;
}) {
  const { lang } = props;
  const [state, action, pending] = useActionState(updateProfile, empty);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "nameLabel")}
        <input name="displayName" maxLength={40} defaultValue={props.displayName ?? ""} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "languageLabel")}
        <select name="preferredLanguage" defaultValue={props.preferredLanguage} className={inputCls}>
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "examLabel")}
        <select name="exam" defaultValue={props.exam} className={inputCls}>
          {PREP_CHOICES.map((e) => (
            <option key={e} value={e}>
              {PREP_NAMES[e][lang]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "stageLabel")}
        <select name="studyStage" defaultValue={props.studyStage ?? "class12"} className={inputCls}>
          <option value="class11">{t(lang, "stageClass11")}</option>
          <option value="class12">{t(lang, "stageClass12")}</option>
          <option value="dropper">{t(lang, "stageDropper")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "targetLabel")}
        <select name="targetYear" defaultValue={props.targetYear ?? props.years[0]} className={inputCls}>
          {props.years.map((y) => (
            <option key={y} value={y}>
              {PREP_NAMES[props.exam][lang]} {y}
            </option>
          ))}
        </select>
      </label>
      <ErrorText lang={lang} error={state.error} />
      <Done lang={lang} done={state.done} />
      <button type="submit" disabled={pending} className={buttonCls}>
        {t(lang, "save")}
      </button>
    </form>
  );
}

export function ResendConsentForm({ lang, parentEmail }: { lang: Lang; parentEmail: string | null }) {
  const [state, action, pending] = useActionState(resendConsent, empty);
  return (
    <form action={action} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "parentEmailLabel")}
        <input name="parentEmail" type="email" required defaultValue={parentEmail ?? ""} className={inputCls} />
      </label>
      <ErrorText lang={lang} error={state.error} />
      <Done lang={lang} done={state.done} />
      <button type="submit" disabled={pending} className={secondaryButtonCls}>
        {t(lang, "resendConsent")}
      </button>
    </form>
  );
}

export function DeleteAccountForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(deleteAccount, empty);
  return (
    <form action={action} className="flex flex-col gap-2">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "deleteHelp")}</p>
      <input name="confirm" autoComplete="off" placeholder="DELETE" aria-label={t(lang, "deleteConfirmLabel")} className={inputCls} />
      <ErrorText lang={lang} error={state.error} />
      <button type="submit" disabled={pending} className={dangerButtonCls}>
        {t(lang, "deleteButton")}
      </button>
    </form>
  );
}
