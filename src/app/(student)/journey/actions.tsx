"use server";

import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { JOURNEY_LEVELS, SURE, UNSURE, type JourneyLevel } from "@/config/journey";
import { MathText } from "@/app/MathText";
import { linkCls } from "@/app/ui";
import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { keyText } from "@/lib/jee/answers";
import { checkAnswers, learnHref, roundOf, startRound, whyFor } from "@/lib/journeyServer";
import { t } from "@/lib/i18n";
import { NUMERIC_INPUT, clampVisitSeconds, isLabelList, isOptionLabel } from "@/lib/player";
import type { ResponseRow } from "@/lib/report";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { finishAttempt } from "@/lib/tests/data";
import type { OptionLabel, QuestionOutcome } from "@/lib/types";

const UUID = /^[0-9a-f-]{36}$/i;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;

/** Start (or go on with) a round of a chapter. */
export async function playLevel(fd: FormData): Promise<void> {
  const chapterId = String(fd.get("chapter") ?? "");
  const level = Number(fd.get("level")) as JourneyLevel;
  if (!/^[a-z0-9-]{1,40}$/.test(chapterId) || !JOURNEY_LEVELS.includes(level)) redirect("/journey");
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/journey");
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (!(await getConsentState(profile)).tracking) redirect("/profile");
  const out = await startRound({ id: user.id, exam: profile.exam, goal: profile.jeeGoal, lang: profile.preferredLanguage }, chapterId, level);
  redirect(out.ok ? `/journey/play/${out.attemptId}` : `/journey/${chapterId}?e=${out.error}`);
}

export interface RoundAnswer {
  questionId: string;
  chosen?: OptionLabel | null;
  multi?: OptionLabel[];
  numeric?: string | null;
  /** null = "I don't know": left blank, no marks lost */
  sure: boolean | null;
  seconds: number;
}
export interface Feedback {
  outcome: QuestionOutcome;
  /** options of the official key, to colour them */
  right: OptionLabel[];
  keyText: string;
  partial: boolean;
  why: ReactNode;
}

/** Save one answer of a round and say at once whether it is right. An answer given before is never changed. */
export async function answerRound(attemptId: string, a: RoundAnswer): Promise<Feedback | null> {
  if (!UUID.test(attemptId) || !a || !QID.test(String(a.questionId))) return null;
  const user = await getSessionUser();
  const profile = await getProfile();
  if (!user || !profile) return null;
  const lang = profile.preferredLanguage;
  const round = await roundOf(attemptId);
  if (!round || round.submitted) return null;
  const blank = a.sure === null;
  const numeric = !blank && typeof a.numeric === "string" && a.numeric.length <= 20 && NUMERIC_INPUT.test(a.numeric) && /\d/.test(a.numeric) ? a.numeric : null;
  const multi = !blank && !numeric && isLabelList(a.multi) ? [...a.multi].sort().join(",") : null;
  const chosen = !blank && !numeric && !multi && isOptionLabel(a.chosen) ? a.chosen : null;
  if (!blank && !numeric && !multi && !chosen) return null;

  const db = await getSupabaseServer();
  const cols = "question_id, chosen, time_taken_sec, confidence, answered_at, numeric_answer, chosen_multi";
  const { error } = await db.from("responses").insert({
    attempt_id: attemptId,
    question_id: a.questionId,
    chosen,
    numeric_answer: numeric,
    chosen_multi: multi,
    confidence: blank ? null : a.sure ? SURE : UNSURE,
    time_taken_sec: clampVisitSeconds(Number(a.seconds)),
  });
  // 23505: this question already has an answer (double tap, second tab): show the feedback of the saved one
  if (error && error.code !== "23505") return null;
  const { data: row } = await db.from("responses").select(cols).eq("attempt_id", attemptId).eq("question_id", a.questionId).maybeSingle();
  if (!row) return null;
  const r = (await checkAnswers(round.testId, [row as ResponseRow])).get(a.questionId);
  if (!r) return null;
  const why = await whyFor(a.questionId, lang);
  const chapterId = round.kind === "journey" ? round.chapterId : r.chapterId;
  const learn = chapterId ? learnHref(profile.exam, chapterId) : null;
  const right = r.multiKey ? [...new Set(r.multiKey.flat())] : Array.isArray(r.answer) ? r.answer : isOptionLabel(r.answer) ? [r.answer] : [];
  return {
    outcome: r.outcome,
    right,
    keyText: keyText(r, t(lang, "orWord")),
    partial: r.partial === true,
    why: why.solution ? (
      <>
        <MathText>{why.solution}</MathText>
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{t(lang, why.proof === "ai" ? "solJeeChecked" : why.proof === "code" ? "solCalcChecked" : "solConceptChecked")}</p>
      </>
    ) : why.passage ? (
      <>
        <p className="text-xs font-semibold">
          {t(lang, "joNcert")}
          {why.passage.heading && `: ${why.passage.heading}`}
        </p>
        <p className="mt-1 whitespace-pre-line">{why.passage.content}</p>
      </>
    ) : learn ? (
      <a href={learn} target="_blank" className={linkCls}>
        {t(lang, "joLearnOpen")}
      </a>
    ) : null,
  };
}

/** End the round and mark it. Questions without an answer count as left blank. */
export async function finishRound(attemptId: string): Promise<void> {
  if (!UUID.test(attemptId)) redirect("/journey");
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/journey");
  if (!(await roundOf(attemptId))) redirect("/journey");
  await finishAttempt(attemptId, user.id);
  redirect(`/journey/play/${attemptId}`);
}

