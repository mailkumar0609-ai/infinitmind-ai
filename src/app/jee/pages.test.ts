import { writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";
import type { StudentProfile } from "@/lib/auth/dal";
import type { JeeMistake } from "@/lib/jee/server";
import type { MarkingResult } from "@/lib/types";

/** The JEE pages with made-up data: they render in both languages, with every text key filled in. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/jee/advancedWeeklyServer", () => ({ getAdvancedWeekly: async () => ({ closesAt: "2027-01-03T18:30:00Z", total: null, rank: { rank: 3, participants: 7 }, papers: [1, 2].map((paper) => ({ testId: `w${paper}`, paper, state: "new", attemptId: null, score: null, maxScore: null })) }) }));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/lib/realResultsServer", () => ({
  keepPrediction: async () => undefined,
  myResults: async () => ({ results: [{ exam: "jee-main", exam_date: "2026-04-04", score: 140, max_score: 300 }], shown: [{ exam: "jee-main", day: "2026-04-01", low: 120, mid: 150, high: 180 }] }),
}));
vi.mock("@/app/(student)/predict/actions", () => ({ saveRealResult: async () => undefined, deleteRealResult: async () => undefined }));
const S = ["mathematics", "physics", "chemistry"] as const;
const stats = S.flatMap((s, k) => Array.from({ length: 10 }, (_, i) => ({ id: `${["mat", "phy", "che"][k]}12-ch${String(i + 1).padStart(2, "0")}`, subject: s, name: `${s} chapter ${i + 1}`, available: 50 - 4 * i, seen: i % 3 ? 6 : 0, right: 2, accuracy: i % 3 ? 2 / 6 : null })));
const questions = S.flatMap((subject, k) => Array.from({ length: 30 }, (_, i) => ({ questionId: `${subject}${i}`, subject, chapterId: `${["mat", "phy", "che"][k]}12-ch01`, outcome: i % 3 ? "correct" : "wrong", marks: 0 })));

vi.mock("@/lib/auth/dal", () => ({ getConsentState: async () => ({ tracking: true }) }));
vi.mock("@/lib/jee/advancedMockServer", async () => {
  const { advancedTotal } = await import("@/lib/agents/advancedMock");
  const part = (score: number) => ({ score, maxScore: 60 });
  const r = { total: { score: 61, maxScore: 180 }, bySubject: { mathematics: part(30), physics: part(27), chemistry: part(4) } } as unknown as MarkingResult;
  const paper = (n: number, state: string, score: number | null) => ({ testId: `t${n}`, paper: n, state, attemptId: state === "new" ? null : "a", score, maxScore: score === null ? null : 180 });
  return { getAdvancedMocks: async () => [{ n: 2, papers: [paper(1, "in_progress", null), paper(2, "new", null)], total: null }, { n: 1, papers: [paper(1, "submitted", 61), paper(2, "submitted", 61)], total: advancedTotal([r, r]) }] };
});
vi.mock("@/lib/jee/server", async () => {
  const { predictSections } = await import("@/lib/agents/predictor");
  const { jeePlan, weakestChapters } = await import("@/lib/jee/progress");
  const mistakes = [
    { attemptId: "a", testTitle: "JEE Main 2026", subject: "physics", picture: "jee/x.webp", stem: "", result: { questionId: "q1", chosen: "B", answer: "C", marks: -1, numericKey: null } },
    { attemptId: "a", testTitle: "JEE Advanced 2024", subject: "mathematics", picture: "jee/y.webp", stem: "", result: { questionId: "q2", chosen: null, chosenMulti: ["A"], multiKey: [["A", "D"]], partial: true, answer: null, marks: 1 } },
    { attemptId: "a", testTitle: "JEE Main 2025", subject: "chemistry", picture: null, stem: "Find n", result: { questionId: "q3", chosen: null, numeric: "7", numericKey: "5..5", answer: null, marks: -1 } },
  ] as unknown as JeeMistake[];
  return {
    getJeeStudy: async (_id: string, _l: string, goal = "main") => ({
      advanced: goal === "advanced" ? { enoughData: true, questions: 90, needed: 0, score: 120, low: 85, high: 155, maxScore: 360, subjects: S.map((subject, i) => ({ subject, percent: i ? 35 : null, needed: i ? 0 : 4 })), lists: [{ id: "crl", chance: "no" }, { id: "obc", chance: "possible" }, { id: "sc", chance: "likely" }] } : null,
      tests: 2, stats, plan: jeePlan(stats, [...S]), weakest: weakestChapters(stats), summary: { recent: [], subjects: S.map((subject) => ({ subject, score: 10, maxScore: 60, seenChapters: 2, chapters: 20 })), mainAverage: { score: 150, papers: 2 }, advancedAverage: { score: 122, papers: 2 } },
      prediction: predictSections([{ questions } as unknown as MarkingResult], S.map((subject) => ({ subject, questions: 25, weights: new Map(stats.filter((c) => c.subject === subject).map((c) => [c.id, c.available])) }))),
    }),
    getJeeMistakes: async () => mistakes,
  };
});
vi.mock("@/lib/practiceServer", () => ({ getPracticeState: async () => ({ due: [{ questionId: "q1", dueAt: "2026-12-30T00:00:00Z", recall: 0.5 }], nextDue: null, tracked: 3, weak: [{ chapterId: "phy12-ch01", name: "Electric Charges and Fields", seen: 5, accuracy: 0.4 }] }) }));
vi.mock("@/lib/lines/server", () => ({ dueCards: async () => ({ cards: [], dueTotal: 12 }) }));
vi.mock("@/lib/agent/weeklyMock", () => ({
  getMockView: async () => ({ mockId: "m", testId: "t", title: "All-India JEE Main Mock · week of 28 Dec 2026", closesAt: "2027-01-03T18:30:00Z", state: "new", attemptId: null, rank: null, histogram: [], past: [] }),
}));
vi.mock("@/lib/agent/today", () => ({
  getToday: async () => ({
    streak: 2, openAttemptId: null, week: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${24 + i}`, status: i > 4 ? "done" : "none" })),
    mission: { id: "m", kind: "focus", status: "ready", testId: "t", attemptId: null, focus: S.map((s) => ({ conceptId: s, chapterId: s, name: `${s} chapter 1`, mastery: 0, probability: 0 })), reasons: [{ key: "rsReview", vars: { n: 2 } }, { key: "rsJeeOften", vars: { name: "Matrices", n: 40 } }, { key: "rsJeeWeak", vars: { name: "Optics", p: 33, n: 40 } }], reviewCount: 2, questions: 15, minutes: 36, score: null, maxScore: null, teach: null, teachSeen: false },
  }),
}));
vi.mock("@/app/(student)/plan/actions", () => ({ setTargetScore: async () => {} }));
vi.mock("@/app/(student)/tests/actions", () => ({ startTest: async () => {}, startAdvancedMock: async () => {}, startMistakeRevision: async () => {}, startWeakPractice: async () => {} }));
vi.mock("@/app/(student)/today/pushActions", () => ({ savePushSubscription: async () => {}, removePushSubscription: async () => {} }));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "ABCDEFGH" }) }) }));
vi.mock("@/app/challenge/actions", () => ({ forgetChallenge: async () => {} }));
vi.mock("@/app/(student)/journey/actions", () => ({ playLevel: async () => {} }));
vi.mock("@/lib/journeyServer", () => ({ getJourney: async () => ({}), nextStep: () => ({ chapter: { id: "phy12-ch01", name: "Electric Charges and Fields" }, level: 2 }) }));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseServer: async () => ({ from: () => ({ select: () => ({ eq: () => ({ not: async () => ({ count: 3 }) }) }) }) }) }));

/** Whole page with the parts that load later (Today's fold). */
const full = async (el: React.ReactNode) => new Response((await prerender(el)).prelude).text();

const profile = (lang: "en" | "hi", jeeGoal = "main") => ({ jeeGoal, targetScore: 180, preferredLanguage: lang, displayName: "Asha Rani", exam: "jee-main", targetYear: 2027, studyStage: "class12", missionReminders: false }) as unknown as StudentProfile;

describe("JEE pages", () => {
  it.each(["en", "hi"] as const)("render in %s", async (lang) => {
    const [{ JeeHome }, { JeePredict }, { JeeChances }, { JeeMock }, { JeeNotebook }, { JeeCalendar }] = await Promise.all([
      import("@/app/(student)/today/JeeHome"), import("./JeePredict"), import("./JeeChances"), import("./JeeMock"), import("./JeeNotebook"), import("./JeeCalendar"),
    ]);
    const p = profile(lang);
    const html = {
      home: await full(await JeeHome({ studentId: "s", profile: p })),
      predict: (await full(await JeePredict({ studentId: "s", profile: p }))).replaceAll("<!-- -->", ""),
      chances: renderToStaticMarkup(await JeeChances({ studentId: "s", profile: p })),
      mock: renderToStaticMarkup(await JeeMock({ profile: p, userId: "u" })),
      notebook: renderToStaticMarkup(await JeeNotebook({ studentId: "s", profile: p })),
      calendar: renderToStaticMarkup(JeeCalendar({ profile: p })),
    };
    for (const [name, h] of Object.entries(html)) {
      expect(h, name).not.toMatch(/undefined|NaN|\{[a-z]+\}|NEET(?! instead)(?! की)/);
      if (process.env.JEE_HTML) writeFileSync(`${process.env.JEE_HTML}/${name}-${lang}.html`, h);
    }
    expect(html.home).toContain("36");
    expect(html.home).toContain("/challenge/ABCDEFGH");
    expect(html.home).toContain("/progress"); // the fold is rendered too
    expect(html.home.indexOf('id="mission"')).toBeLessThan(html.home.indexOf('id="more-tools"'));
    expect(html.notebook).toContain("A, D");
    expect(html.notebook).toContain("/jee/x.webp");
    expect(html.predict).toContain("/ 300");
  });

  it.each(["en", "hi"] as const)("render for the JEE Advanced goal in %s", async (lang) => {
    vi.useFakeTimers({ now: new Date("2027-01-02T08:00:00Z"), toFake: ["Date"] });
    const [{ JeeHome }, { JeePredict }, { JeeChances }, { JeeMock }, { JeePlan }, { JeeProgress }, { JeeCalendar }] = await Promise.all([
      import("@/app/(student)/today/JeeHome"), import("./JeePredict"), import("./JeeChances"), import("./JeeMock"), import("./JeePlan"), import("./JeeProgress"), import("./JeeCalendar"),
    ]);
    const p = profile(lang, "advanced");
    const html = {
      home: await full(await JeeHome({ studentId: "s", profile: p })),
      predict: (await full(await JeePredict({ studentId: "s", profile: p }))).replaceAll("<!-- -->", ""),
      chances: renderToStaticMarkup(await JeeChances({ studentId: "s", profile: p })),
      mock: renderToStaticMarkup(await JeeMock({ profile: p, userId: "u" })),
      plan: renderToStaticMarkup(await JeePlan({ studentId: "s", profile: p })),
      progress: renderToStaticMarkup(await JeeProgress({ studentId: "s", profile: p })),
      calendar: renderToStaticMarkup(JeeCalendar({ profile: p })),
    };
    vi.useRealTimers();
    for (const [name, h] of Object.entries(html)) {
      expect(h, name).not.toMatch(/undefined|NaN|\{[a-z]+\}/);
      if (process.env.JEE_HTML) writeFileSync(`${process.env.JEE_HTML}/adv-${name}-${lang}.html`, h);
    }
    expect(html.home).toContain("141");
    expect(html.home).toMatch(/18/);
    expect(html.predict).toContain("/ 360");
    expect(html.plan).toContain("level=advanced");
    expect(html.chances).toContain("level=advanced");
    expect(html.progress).toContain("122");
    expect(html.mock.indexOf('id="advanced"')).toBeLessThan(html.mock.indexOf("All-India JEE Main Mock · week"));
  });
});
