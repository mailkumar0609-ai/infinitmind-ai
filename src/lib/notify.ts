/**
 * Notifications from the agents (pure: no I/O, so they can be unit-tested).
 *  - signed unsubscribe links (HMAC, no database token needed)
 *  - weekly progress summary from attempts, missions and concept mastery
 *  - email text in the student's language (en / hi)
 * Wording follows CLAUDE.md rule 9: "high-probability topic", never "questions that will come".
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Email } from "@/lib/email";
import type { Lang } from "@/lib/i18n";
import type { MarkingResult } from "@/lib/types";

export type UnsubscribeKind = "student" | "parent";

function secret(): string {
  const s = process.env.NOTIFY_SECRET ?? process.env.CRON_SECRET;
  if (!s) throw new Error("Set NOTIFY_SECRET (or CRON_SECRET) to sign unsubscribe links");
  return s;
}

export function signUnsubscribe(kind: UnsubscribeKind, id: string, key = secret()): string {
  return createHmac("sha256", key).update(`unsubscribe:${kind}:${id}`).digest("base64url").slice(0, 32);
}

export function verifyUnsubscribe(kind: UnsubscribeKind, id: string, sig: string, key = secret()): boolean {
  const want = Buffer.from(signUnsubscribe(kind, id, key));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function unsubscribeUrl(appUrl: string, kind: UnsubscribeKind, id: string, key = secret()): string {
  const u = new URL("/unsubscribe", appUrl);
  u.searchParams.set("k", kind);
  u.searchParams.set("id", id);
  u.searchParams.set("s", signUnsubscribe(kind, id, key));
  return u.toString();
}

// ── weekly summary ──────────────────────────────────────────────────────────

export interface WeeklySummary {
  missionsDone: number;
  missionDays: number;
  tests: number;
  answered: number;
  correct: number;
  accuracy: number | null; // correct / answered
  scorePercent: number | null; // total score / total max
  strongest: { name: string; mastery: number }[];
  weakest: { name: string; mastery: number }[];
}

export function weeklySummary(
  attempts: MarkingResult[],
  missions: { status: string }[],
  mastery: { name: string; mastery: number; attempts: number }[],
): WeeklySummary {
  let answered = 0;
  let correct = 0;
  let score = 0;
  let max = 0;
  for (const r of attempts) {
    answered += r.total.correct + r.total.wrong;
    correct += r.total.correct;
    score += r.total.score;
    max += r.total.maxScore;
  }
  const known = mastery.filter((m) => m.attempts > 0);
  const byStrength = [...known].sort((a, b) => b.mastery - a.mastery || a.name.localeCompare(b.name));
  // With few known topics, split them so parents see both what is going well and what needs work.
  const k = Math.min(3, Math.floor(byStrength.length / 2));
  const strongest = byStrength.slice(0, k);
  const weakest = [...byStrength].reverse().slice(0, Math.min(3, byStrength.length - k));
  return {
    missionsDone: missions.filter((m) => m.status === "done").length,
    missionDays: missions.length,
    tests: attempts.length,
    answered,
    correct,
    accuracy: answered ? correct / answered : null,
    scorePercent: max ? score / max : null,
    strongest: strongest.map(({ name, mastery: m }) => ({ name, mastery: m })),
    weakest: weakest.map(({ name, mastery: m }) => ({ name, mastery: m })),
  };
}

// ── email text ──────────────────────────────────────────────────────────────

const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
const FOOTER = "InfiniteMind AI · NEET practice";

const MISSION_KIND: Record<string, Record<Lang, string>> = {
  warmup: { en: "Warm-up", hi: "वार्म-अप" },
  focus: { en: "Focus practice", hi: "फ़ोकस अभ्यास" },
  review: { en: "Review day", hi: "दोहराने का दिन" },
  mock: { en: "Mock test day", hi: "मॉक टेस्ट का दिन" },
};

export function missionReminderEmail(o: {
  to: string;
  lang: Lang;
  name: string | null;
  kind: string;
  questions: number;
  minutes: number;
  focus: string[];
  reviewCount: number;
  streak: number;
  todayUrl: string;
  unsubscribeUrl: string;
}): Email {
  const kind = MISSION_KIND[o.kind]?.[o.lang] ?? o.kind;
  if (o.lang === "hi") {
    return {
      to: o.to,
      subject: `आज का मिशन: ${kind} · ${o.questions} प्रश्न`,
      text: [
        `${o.name ? `${o.name}, ` : ""}आपका आज का मिशन तैयार है।`,
        "",
        `${kind} · ${o.questions} प्रश्न · ${o.minutes} मिनट`,
        ...(o.focus.length ? [`विषय: ${o.focus.join(" · ")}`] : []),
        ...(o.reviewCount ? [`पहले गलत हुए ${o.reviewCount} प्रश्न फिर से हल करने के लिए वापस आए हैं।`] : []),
        ...(o.streak > 0 ? [`लगातार: ${o.streak} दिन — इसे जारी रखें!`] : []),
        "",
        `शुरू करें: ${o.todayUrl}`,
        "",
        `ये ईमेल बंद करने के लिए: ${o.unsubscribeUrl}`,
        FOOTER,
      ].join("\n"),
    };
  }
  return {
    to: o.to,
    subject: `Today's mission: ${kind} · ${o.questions} questions`,
    text: [
      `${o.name ? `Hi ${o.name}, ` : ""}your mission for today is ready.`,
      "",
      `${kind} · ${o.questions} questions · ${o.minutes} minutes`,
      ...(o.focus.length ? [`Topics: ${o.focus.join(" · ")}`] : []),
      ...(o.reviewCount ? [`${o.reviewCount} question(s) you got wrong earlier are back for another try.`] : []),
      ...(o.streak > 0 ? [`Streak: ${o.streak} day(s) — keep it going!`] : []),
      "",
      `Start: ${o.todayUrl}`,
      "",
      `Stop these emails: ${o.unsubscribeUrl}`,
      FOOTER,
    ].join("\n"),
  };
}

/** One thing a parent can do this week, from the Weekly Review verdict (never pressure; support only). */
export function parentTip(verdict: "great" | "steady" | "slow" | "restart", lang: Lang): string {
  const en = {
    great: "What helps now: notice the effort, not only the marks. A word of praise for the routine keeps it going.",
    steady: "What helps now: a fixed, quiet study time each day (even 30 minutes) makes the habit easier.",
    slow: "What helps now: ask what got in the way this week, without blame. Short daily missions are enough to restart.",
    restart: "What helps now: suggest starting with today's short mission together. Ten minutes is a good restart.",
  };
  const hi = {
    great: "अभी क्या मदद करेगा: सिर्फ़ अंक नहीं, मेहनत की भी तारीफ़ करें। इससे दिनचर्या बनी रहती है।",
    steady: "अभी क्या मदद करेगा: रोज़ एक तय, शांत पढ़ाई का समय (30 मिनट भी) आदत को आसान बनाता है।",
    slow: "अभी क्या मदद करेगा: बिना दोष दिए पूछें कि इस हफ़्ते क्या रुकावट आई। रोज़ के छोटे मिशन फिर शुरू करने के लिए काफ़ी हैं।",
    restart: "अभी क्या मदद करेगा: आज का छोटा मिशन साथ में शुरू करने का सुझाव दें। दस मिनट एक अच्छी शुरुआत है।",
  };
  return (lang === "hi" ? hi : en)[verdict];
}

export function parentWeeklyEmail(o: {
  to: string;
  lang: Lang;
  studentName: string | null;
  summary: WeeklySummary;
  unsubscribeUrl: string;
  grievanceEmail: string | null;
  /** Weekly Review agent: change in predicted score since last week, and one tip for the parent. */
  scoreChange?: number | null;
  tip?: string | null;
}): Email {
  const s = o.summary;
  const list = (xs: { name: string; mastery: number }[]) => xs.map((x) => `  • ${x.name} (${pct(x.mastery)})`).join("\n");
  if (o.lang === "hi") {
    const who = o.studentName ?? "आपके बच्चे";
    return {
      to: o.to,
      subject: `${who} की इस सप्ताह की प्रगति — InfiniteMind AI`,
      text: [
        `नमस्ते, यह ${who} की NEET तैयारी का साप्ताहिक सारांश है।`,
        "",
        `• दैनिक मिशन पूरे: ${s.missionsDone} / ${s.missionDays}`,
        `• टेस्ट दिए: ${s.tests}`,
        `• हल किए प्रश्न: ${s.answered}, सही: ${s.correct} (सटीकता ${pct(s.accuracy)})`,
        `• कुल अंक: ${pct(s.scorePercent)} (+4 / −1 के साथ)`,
        ...(s.strongest.length ? ["", "सबसे मज़बूत विषय:", list(s.strongest)] : []),
        ...(s.weakest.length ? ["", "जिन पर और अभ्यास चाहिए:", list(s.weakest)] : []),
        ...(s.tests === 0 ? ["", "इस सप्ताह कोई टेस्ट नहीं दिया गया। रोज़ का छोटा मिशन (15–20 मिनट) सबसे अच्छा तरीका है।"] : []),
        ...(o.scoreChange ? ["", `अनुमानित NEET स्कोर पिछले हफ़्ते से ${o.scoreChange > 0 ? "+" : "−"}${Math.abs(o.scoreChange)} अंक (बच्चे के अपने उत्तरों से अनुमान, कोई गारंटी नहीं)।`] : []),
        ...(o.tip ? ["", o.tip] : []),
        "",
        "आप यह ईमेल इसलिए पा रहे हैं क्योंकि आपने इस अकाउंट के लिए सहमति दी थी।",
        `साप्ताहिक ईमेल बंद करने के लिए: ${o.unsubscribeUrl}`,
        ...(o.grievanceEmail ? [`सहमति वापस लेने या डेटा हटवाने के लिए: ${o.grievanceEmail}`] : []),
        FOOTER,
      ].join("\n"),
    };
  }
  const who = o.studentName ?? "Your child";
  return {
    to: o.to,
    subject: `${who}'s progress this week — InfiniteMind AI`,
    text: [
      `Hello, here is ${o.studentName ? `${o.studentName}'s` : "your child's"} NEET practice for the week.`,
      "",
      `• Daily missions done: ${s.missionsDone} of ${s.missionDays}`,
      `• Tests taken: ${s.tests}`,
      `• Questions answered: ${s.answered}, correct: ${s.correct} (accuracy ${pct(s.accuracy)})`,
      `• Marks: ${pct(s.scorePercent)} of the maximum (with +4 / −1 marking)`,
      ...(s.strongest.length ? ["", "Strongest topics:", list(s.strongest)] : []),
      ...(s.weakest.length ? ["", "Topics that need more practice:", list(s.weakest)] : []),
      ...(s.tests === 0 ? ["", "No tests this week. A short daily mission (15–20 minutes) is the best way to keep going."] : []),
      ...(o.scoreChange ? ["", `Predicted NEET score ${o.scoreChange > 0 ? "up" : "down"} ${Math.abs(o.scoreChange)} marks since last week (an estimate from their own answers, not a guarantee).`] : []),
      ...(o.tip ? ["", o.tip] : []),
      "",
      "You get this email because you gave consent for this account.",
      `Stop the weekly email: ${o.unsubscribeUrl}`,
      ...(o.grievanceEmail ? [`To withdraw consent or have data deleted: ${o.grievanceEmail}`] : []),
      FOOTER,
    ].join("\n"),
  };
}
