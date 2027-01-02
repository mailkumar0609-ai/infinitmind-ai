"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { saveOnboarding, type OnboardingState } from "./actions";
import { t, type Lang } from "@/lib/i18n";
import { PREP_CHOICES, PREP_NAMES, type PrepChoice } from "@/config/neetPattern";
import { TARGET_RANGE } from "@/lib/goal";
import { inputCls, buttonCls, linkCls, ErrorText } from "@/app/ui";

export function OnboardingForm({ lang, years }: { lang: Lang; years: number[] }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(saveOnboarding, { error: null });
  const [age, setAge] = useState<"adult" | "minor" | "">("");
  const [exam, setExam] = useState<PrepChoice>("neet");

  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t(lang, "obExamLabel")}</legend>
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          {PREP_CHOICES.map((e) => (
            <label key={e} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border-2 px-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 text-sm font-semibold ${exam === e ? "border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-200" : "border-zinc-300 dark:border-zinc-700"}`}>
              <input type="radio" name="exam" value={e} checked={exam === e} onChange={() => setExam(e)} className="sr-only" />
              {PREP_NAMES[e][lang]}
            </label>
          ))}
        </div>
        {exam === "jee-advanced" && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "obAdvancedNote")}</p>}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "nameLabel")}
        <input name="displayName" maxLength={40} autoComplete="given-name" className={inputCls} />
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "languageLabel")}
        <select name="preferredLanguage" defaultValue={lang} className={inputCls}>
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "stageLabel")}
        <select name="studyStage" defaultValue="class12" className={inputCls}>
          <option value="class11">{t(lang, "stageClass11")}</option>
          <option value="class12">{t(lang, "stageClass12")}</option>
          <option value="dropper">{t(lang, "stageDropper")}</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "targetLabel")}
        <select name="targetYear" defaultValue={years[0]} className={inputCls}>
          {years.map((y) => (
            <option key={y} value={y}>
              {PREP_NAMES[exam][lang]} {y}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, exam === "jee-advanced" ? "obTargetScoreAdv" : exam === "jee-main" ? "obTargetScoreJee" : "obTargetScore")}
        <input name="targetScore" type="number" inputMode="numeric" min={TARGET_RANGE[exam][0]} max={TARGET_RANGE[exam][1]} step={1} placeholder={exam === "jee-advanced" ? "150" : exam === "jee-main" ? "200" : "600"} className={inputCls} />
        <span className="text-xs font-normal text-zinc-600 dark:text-zinc-400">{t(lang, "obTargetScoreHelp")}</span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t(lang, "ageLabel")}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="age" value="adult" required onChange={() => setAge("adult")} />
          {t(lang, "ageAdult")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="age" value="minor" onChange={() => setAge("minor")} />
          {t(lang, "ageMinor")}
        </label>
      </fieldset>

      {age === "minor" && (
        <div className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/40">
          <p className="text-sm">{t(lang, "minorNote")}</p>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "parentEmailLabel")}
            <input name="parentEmail" type="email" required inputMode="email" className={inputCls} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "parentNameLabel")}
            <input name="parentName" maxLength={60} className={inputCls} />
          </label>
        </div>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="privacy" required className="mt-1" />
        <span>
          {t(lang, "privacyAgree")} —{" "}
          <Link href={`/privacy?lang=${lang}`} target="_blank" className={linkCls}>
            {t(lang, "privacyLink")}
          </Link>
        </span>
      </label>

      <ErrorText lang={lang} error={state.error} />
      <button type="submit" disabled={pending} className={buttonCls}>
        {t(lang, "save")}
      </button>
    </form>
  );
}
