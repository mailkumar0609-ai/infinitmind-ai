/**
 * NEET UG exam pattern — kept as CONFIG, never hard-coded in logic.
 * NTA has changed the pattern several times (Section B in 2021–2024, removed in 2025).
 * When NTA publishes a new information bulletin, update this file only.
 */

export type SubjectId = "physics" | "chemistry" | "botany" | "zoology" | "mathematics";

/** Exams the app prepares students for (profiles.exam, questions.exam). Founder decision 2026-12-30: JEE Main added. */
export type ExamId = "neet" | "jee-main";
export const EXAMS: ExamId[] = ["neet", "jee-main"];

export interface MarkingScheme {
  correct: number;
  wrong: number;
  unattempted: number;
  /** Marks every candidate gets for a dropped / bonus question, whatever they answered. */
  bonus: number;
}

export interface SubjectSection {
  subject: SubjectId;
  /** Questions that count towards the score. */
  questions: number;
  /** Of those, how many are numerical-value questions (typed answer, no options). JEE Main Section B. */
  numerical?: number;
}

/**
 * "Answer any N of these" block (NEET 2021–2024 Section B: 15 questions, the first 10 attempted are evaluated).
 * Identified by the question number printed in the paper (q_no).
 */
export interface OptionalGroup {
  id: string;
  subject: SubjectId;
  fromQ: number;
  toQ: number;
  /** Only the first N attempted questions (in question-number order) are evaluated. */
  evaluateFirst: number;
}

export interface ExamPattern {
  id: string;
  /** Exam this pattern belongs to; defaults to NEET when left out. */
  exam?: ExamId;
  name: string;
  /** Year the pattern was confirmed against the official NTA bulletin. */
  verifiedFor: number | null;
  durationMin: number;
  optionsPerQuestion: number;
  sections: SubjectSection[];
  marking: MarkingScheme;
  optionalGroups?: OptionalGroup[];
}

export const NEET_MARKING: MarkingScheme = {
  correct: 4,
  wrong: -1,
  unattempted: 0,
  bonus: 4,
};

/** Full NEET UG paper as conducted in 2025 and 2026: 180 compulsory questions, 720 marks, 3 hours. */
export const NEET_UG_PATTERN: ExamPattern = {
  id: "neet-ug-2026",
  name: "NEET UG (full paper)",
  verifiedFor: 2026,
  durationMin: 180,
  optionsPerQuestion: 4,
  sections: [
    { subject: "physics", questions: 45 },
    { subject: "chemistry", questions: 45 },
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
};

/** Subjects in the order NTA prints them in the paper (Physics, Chemistry, Botany, Zoology). */
export const SUBJECTS: SubjectId[] = NEET_UG_PATTERN.sections.map((s) => s.subject);

/** Position of a subject in the paper, for ordering a test. */
export const subjectOrder = (s: SubjectId) => (s === "mathematics" ? -1 : SUBJECTS.indexOf(s)); // JEE Main prints Mathematics first

/**
 * The three NEET subjects as students and forecasts see them: Biology is printed as Botany + Zoology but is one
 * subject in NCERT, in the past-paper data and in the forecast models.
 */
export type SubjectGroup = "physics" | "chemistry" | "biology";
export const SUBJECT_GROUPS: Record<SubjectGroup, SubjectId[]> = {
  physics: ["physics"],
  chemistry: ["chemistry"],
  biology: ["botany", "zoology"],
};
export const GROUPS = Object.keys(SUBJECT_GROUPS) as SubjectGroup[];
export const groupOf = (s: SubjectId): SubjectGroup =>
  GROUPS.find((g) => SUBJECT_GROUPS[g].includes(s)) ?? "biology";

/** Part of the paper for one subject group: same sections and 1 minute per question. */
function partPattern(id: string, name: string, group: SubjectGroup): ExamPattern {
  const sections = NEET_UG_PATTERN.sections.filter((s) => SUBJECT_GROUPS[group].includes(s.subject));
  const n = sections.reduce((sum, s) => sum + s.questions, 0);
  return { ...NEET_UG_PATTERN, id, name, verifiedFor: null, sections, durationMin: Math.round((NEET_UG_PATTERN.durationMin * n) / 180) };
}

/** Physics part of the paper: 45 questions, 45 minutes. */
export const PHYSICS_MOCK_PATTERN = partPattern("physics-mock-45", "Physics mock", "physics");
/** Chemistry part of the paper: 45 questions, 45 minutes. */
export const CHEMISTRY_MOCK_PATTERN = partPattern("chemistry-mock-45", "Chemistry mock", "chemistry");

/** MVP mock: Biology half of the paper (Botany + Zoology), 90 questions, time scaled to 90 minutes. */
export const BIOLOGY_MOCK_PATTERN: ExamPattern = {
  id: "biology-mock-90",
  name: "Biology mock (Botany + Zoology)",
  verifiedFor: null,
  durationMin: 90,
  optionsPerQuestion: 4,
  sections: [
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
};

/**
 * Past NEET/AIPMT Biology papers played as practice tests (supabase/data/past_paper_tests.sql).
 * The real paper decides the question count (89–100); time is 1 minute per question, stored per test in
 * tests.duration_min. Section counts here are nominal; marking uses NEET +4 / −1 / 0.
 * 2021–2024 papers (Section B, "answer any 10 of 15") are not offered until that rule is in the Marker.
 */
export const BIOLOGY_PYQ_PATTERN: ExamPattern = {
  id: "biology-pyq",
  name: "Past NEET/AIPMT Biology paper",
  verifiedFor: null,
  durationMin: 90,
  optionsPerQuestion: 4,
  sections: [
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
};

/**
 * NEET 2021–2024 Biology (verified against the NTA bulletins for those years): per subject 35 compulsory
 * questions (Section A) + 15 in Section B of which candidates answer any 10; if more than 10 are answered,
 * only the first 10 attempted are evaluated. Question numbers as printed in the 200-question paper.
 * Time is 1 minute per evaluated question (90 questions → 90 minutes).
 */
export const BIOLOGY_PYQ_SECTION_B_PATTERN: ExamPattern = {
  id: "biology-pyq-2021",
  name: "Past NEET Biology paper with Section B (2021–2024)",
  verifiedFor: 2024,
  durationMin: 90,
  optionsPerQuestion: 4,
  sections: [
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
  optionalGroups: [
    { id: "botany-B", subject: "botany", fromQ: 136, toQ: 150, evaluateFirst: 10 },
    { id: "zoology-B", subject: "zoology", fromQ: 186, toQ: 200, evaluateFirst: 10 },
  ],
};

/**
 * Past NEET/AIPMT Physics or Chemistry papers played as practice tests (supabase/data/past_paper_tests.sql). Only
 * the questions that passed the import checks are in the test, so it can be shorter than the printed 45–50; 1 minute
 * per question, stored per test in tests.duration_min.
 */
export const PHYSICS_PYQ_PATTERN: ExamPattern = { ...PHYSICS_MOCK_PATTERN, id: "physics-pyq", name: "Past NEET/AIPMT Physics paper" };
export const CHEMISTRY_PYQ_PATTERN: ExamPattern = { ...CHEMISTRY_MOCK_PATTERN, id: "chemistry-pyq", name: "Past NEET/AIPMT Chemistry paper" };

/**
 * NEET 2021–2024 Physics / Chemistry: 35 compulsory + 15 in Section B (answer any 10; if more are answered, only the
 * first 10 attempted count). Question numbers as printed: Physics 1–50 (B 36–50), Chemistry 51–100 (B 86–100).
 */
export const PHYSICS_PYQ_SECTION_B_PATTERN: ExamPattern = {
  ...PHYSICS_PYQ_PATTERN,
  id: "physics-pyq-2021",
  name: "Past NEET Physics paper with Section B (2021–2024)",
  verifiedFor: 2024,
  optionalGroups: [{ id: "physics-B", subject: "physics", fromQ: 36, toQ: 50, evaluateFirst: 10 }],
};
export const CHEMISTRY_PYQ_SECTION_B_PATTERN: ExamPattern = {
  ...CHEMISTRY_PYQ_PATTERN,
  id: "chemistry-pyq-2021",
  name: "Past NEET Chemistry paper with Section B (2021–2024)",
  verifiedFor: 2024,
  optionalGroups: [{ id: "chemistry-B", subject: "chemistry", fromQ: 86, toQ: 100, evaluateFirst: 10 }],
};

/** Older Biology-only chapter tests (kept so their attempts still mark); new ones use CHAPTER_TEST_PATTERN. */
export const BIOLOGY_CHAPTER_PATTERN: ExamPattern = {
  id: "biology-chapter",
  name: "Chapter test (Biology)",
  verifiedFor: null,
  durationMin: 30,
  optionsPerQuestion: 4,
  sections: [
    { subject: "botany", questions: 0 },
    { subject: "zoology", questions: 0 },
  ],
  marking: NEET_MARKING,
};

/** Student-built chapter test over any subjects: any number of questions, NEET marking, 1 minute per question. */
export const CHAPTER_TEST_PATTERN: ExamPattern = {
  id: "neet-chapter",
  name: "Chapter test",
  verifiedFor: null,
  durationMin: 30,
  optionsPerQuestion: 4,
  sections: SUBJECTS.map((subject) => ({ subject, questions: 0 })),
  marking: NEET_MARKING,
};

/** First-day diagnostic: 10 questions from each subject, 40 minutes. Shows where to start. */
export const DIAGNOSTIC_PER_SUBJECT = 10;
export const DIAGNOSTIC_PATTERN: ExamPattern = {
  ...NEET_UG_PATTERN,
  id: "diagnostic-40",
  name: "Diagnostic test",
  verifiedFor: null,
  durationMin: 40,
  sections: SUBJECTS.map((subject) => ({ subject, questions: DIAGNOSTIC_PER_SUBJECT })),
};

/** Mocks a student can take: the full paper or one subject's part of it. */
export type MockScope = "full" | SubjectGroup;
export const MOCK_PATTERNS: Record<MockScope, ExamPattern> = {
  full: NEET_UG_PATTERN,
  physics: PHYSICS_MOCK_PATTERN,
  chemistry: CHEMISTRY_MOCK_PATTERN,
  biology: BIOLOGY_MOCK_PATTERN,
};
export const MOCK_SCOPES = Object.keys(MOCK_PATTERNS) as MockScope[];

/** Minutes allowed per question in practice tests built from past papers or by the test builder. */
export const MINUTES_PER_QUESTION = 1;

export const PATTERNS: Record<string, ExamPattern> = {
  [NEET_UG_PATTERN.id]: NEET_UG_PATTERN,
  [BIOLOGY_MOCK_PATTERN.id]: BIOLOGY_MOCK_PATTERN,
  [BIOLOGY_PYQ_PATTERN.id]: BIOLOGY_PYQ_PATTERN,
  [BIOLOGY_PYQ_SECTION_B_PATTERN.id]: BIOLOGY_PYQ_SECTION_B_PATTERN,
  [BIOLOGY_CHAPTER_PATTERN.id]: BIOLOGY_CHAPTER_PATTERN,
  [PHYSICS_MOCK_PATTERN.id]: PHYSICS_MOCK_PATTERN,
  [CHEMISTRY_MOCK_PATTERN.id]: CHEMISTRY_MOCK_PATTERN,
  [CHAPTER_TEST_PATTERN.id]: CHAPTER_TEST_PATTERN,
  [DIAGNOSTIC_PATTERN.id]: DIAGNOSTIC_PATTERN,
  [PHYSICS_PYQ_PATTERN.id]: PHYSICS_PYQ_PATTERN,
  [CHEMISTRY_PYQ_PATTERN.id]: CHEMISTRY_PYQ_PATTERN,
  [PHYSICS_PYQ_SECTION_B_PATTERN.id]: PHYSICS_PYQ_SECTION_B_PATTERN,
  [CHEMISTRY_PYQ_SECTION_B_PATTERN.id]: CHEMISTRY_PYQ_SECTION_B_PATTERN,
};

/** The optional group a question belongs to, by its printed question number. */
export function optionalGroupOf(p: ExamPattern, subject: SubjectId, qNo: number | null | undefined): OptionalGroup | null {
  if (qNo == null) return null;
  return p.optionalGroups?.find((g) => g.subject === subject && qNo >= g.fromQ && qNo <= g.toQ) ?? null;
}

export function getPattern(id: string): ExamPattern | null {
  return PATTERNS[id] ?? null;
}

/** Seconds of grace after the timer ends during which answers already on their way are still accepted (DB: 2 min). */
export const ANSWER_GRACE_SEC = 120;

export const totalQuestions = (p: ExamPattern) =>
  p.sections.reduce((sum, s) => sum + s.questions, 0);

export const maxScore = (p: ExamPattern) => totalQuestions(p) * p.marking.correct;

/**
 * NCERT chapter ids of every subject: bio11-ch05, phy12-ch03, che11-ch07; "x" chapters are NEET syllabus topics with
 * no chapter in the current NCERT books (che12-x07 p-Block 15–18, che12-x17 practical chemistry).
 */
export const CHAPTER_ID_RE = /^(bio|phy|che|mat)1[12]-(ch|x)\d{2}$/;
export const SECTION_ID_RE = /^(bio|phy|che)1[12]-(ch|x)\d{2}-s[\d.]{1,10}$/;
export const isChapterId = (v: string): boolean => CHAPTER_ID_RE.test(v);

/** Subject group of an NCERT chapter, line or section id (bio… / phy… / che…). */
export const groupOfChapter = (id: string): SubjectGroup =>
  id.startsWith("phy") ? "physics" : id.startsWith("che") ? "chemistry" : "biology";

/**
 * Real-paper mocks (year mocks): a past NEET/AIPMT paper taken in today's pattern.
 * 2021–2024 papers had 200 questions in blocks of 50 per subject (Section A 35 + Section B 15, answer any 10 of B),
 * i.e. 45 answered per block. In a year mock the first 45 of each 50-block are kept (Section A + the first 10 of B),
 * which is exactly today's 45 per subject. Papers from YEAR_MOCK_FROM on are offered (180-question NEET era); a paper
 * is offered only when at least YEAR_MOCK_MIN_ORIGINAL of its own questions are live (the rest are filled).
 */
export const OLD_SECTION_B = { blockSize: 50, answeredPerBlock: 45 } as const;
export const YEAR_MOCK_FROM = 2013;
export const YEAR_MOCK_MIN_ORIGINAL = 120;

/**
 * Biology diagram questions, as in the real paper. NEET 2024 had 7 diagram questions in Biology and NEET 2025 had 4
 * (counted in our bank: has_diagram on the imported papers), about 6 per 90 Biology questions. Every practice set
 * with Biology (mocks, chapter tests, daily missions, drills) carries them at this rate, at least one once a set has
 * BIO_DIAGRAM_MIN_SET Biology questions, so reading a figure under time is practised every day, never on its own.
 */
export const BIO_DIAGRAM_SHARE = 0.06;
export const BIO_DIAGRAM_MIN_SET = 5;


// ─────────────────────────────────────────────────────────────
// JEE Main (Paper 1, B.E./B.Tech)
// ─────────────────────────────────────────────────────────────

/**
 * JEE Main 2026 Paper 1 as described for the 2026 sessions: per subject 20 MCQs (Section A) + 5 numerical-value
 * questions (Section B), all compulsory; +4 / −1 / 0 for both kinds; 75 questions, 300 marks, 3 hours.
 * verifiedFor stays null until the NTA Information Bulletin itself is checked (pattern taken from 2026 summaries).
 */
export const JEE_MARKING: MarkingScheme = { correct: 4, wrong: -1, unattempted: 0, bonus: 4 };

export const JEE_MAIN_PATTERN: ExamPattern = {
  id: "jee-main-2026",
  name: "JEE Main Paper 1 (full paper)",
  exam: "jee-main",
  verifiedFor: 2026,
  durationMin: 180,
  optionsPerQuestion: 4,
  sections: [
    { subject: "mathematics", questions: 25, numerical: 5 },
    { subject: "physics", questions: 25, numerical: 5 },
    { subject: "chemistry", questions: 25, numerical: 5 },
  ],
  marking: JEE_MARKING,
};

/**
 * JEE Main 2021–2024 Paper 1: per subject 20 MCQs + 10 numerical-value questions of which any 5 are answered
 * (90 questions printed, 75 evaluated, 300 marks). Question numbers as printed: Mathematics 1–30, Physics 31–60,
 * Chemistry 61–90.
 */
export const JEE_MAIN_SECTION_B_PATTERN: ExamPattern = {
  ...JEE_MAIN_PATTERN,
  id: "jee-main-2024",
  name: "JEE Main Paper 1 (2021–2024, Section B: any 5 of 10)",
  verifiedFor: 2024,
  optionalGroups: [
    { id: "mathematics-b", subject: "mathematics", fromQ: 21, toQ: 30, evaluateFirst: 5 },
    { id: "physics-b", subject: "physics", fromQ: 51, toQ: 60, evaluateFirst: 5 },
    { id: "chemistry-b", subject: "chemistry", fromQ: 81, toQ: 90, evaluateFirst: 5 },
  ],
};

/**
 * IIT-JEE 2007–2012 and JEE Advanced 2013–2026, one paper (Paper 1 or 2) at a time: 3 hours, three subjects. Question
 * types and marks change every year and section, so every question carries its own marks (questions.marks_*); the
 * marks here are only a fallback. JEE students see these papers beside JEE Main; they are not a separate goal yet.
 */
export const JEE_ADVANCED_PATTERN: ExamPattern = {
  ...JEE_MAIN_PATTERN,
  id: "jee-advanced",
  name: "IIT-JEE / JEE Advanced past paper",
  verifiedFor: null,
  marking: { correct: 4, wrong: -1, unattempted: 0, bonus: 4 },
};

export type AdvancedKind = "one" | "multi" | "num";
/**
 * Full JEE Advanced mock: two papers of 3 hours on one day, laid out as in 2026 (sections per subject: question type,
 * marks, number of questions). Questions come from official papers up to `untilYear`, so the newest real papers stay unseen.
 * `qualify`: least percentage of marks for a rank list in 2026 (jeeadv.ac.in, Result2026PressRelease.pdf).
 */
export const JEE_ADVANCED_MOCK: {
  durationMin: number;
  untilYear: number;
  papers: { kind: AdvancedKind; marks: number; questions: number }[][];
  qualify: { year: number; lists: { id: "crl" | "obc" | "sc"; subject: number; total: number }[] };
} = {
  durationMin: 180,
  untilYear: 2022,
  papers: [
    [{ kind: "one", marks: 3, questions: 4 }, { kind: "multi", marks: 4, questions: 4 }, { kind: "num", marks: 4, questions: 4 }, { kind: "one", marks: 4, questions: 4 }],
    [{ kind: "one", marks: 3, questions: 4 }, { kind: "multi", marks: 4, questions: 5 }, { kind: "num", marks: 4, questions: 5 }, { kind: "num", marks: 2, questions: 4 }],
  ],
  qualify: { year: 2026, lists: [{ id: "crl", subject: 7.3, total: 25.56 }, { id: "obc", subject: 6.51, total: 22.78 }, { id: "sc", subject: 3.65, total: 12.78 }] },
};

/** Subjects of each exam, in the order the paper prints them. Use this, never a hard-coded list. */
export const EXAM_SUBJECTS: Record<ExamId, SubjectId[]> = {
  neet: NEET_UG_PATTERN.sections.map((s) => s.subject),
  "jee-main": JEE_MAIN_PATTERN.sections.map((s) => s.subject),
};

/** Full-paper pattern of each exam. */
export const EXAM_FULL_PATTERN: Record<ExamId, ExamPattern> = {
  neet: NEET_UG_PATTERN,
  "jee-main": JEE_MAIN_PATTERN,
};

/** Practice pace: NEET 1 minute a question; JEE Main 180 minutes for 75 questions. */
export const EXAM_MINUTES_PER_QUESTION: Record<ExamId, number> = {
  neet: MINUTES_PER_QUESTION,
  "jee-main": JEE_MAIN_PATTERN.durationMin / 75,
};

/** Highest possible score in each exam (for target scores). */
export const EXAM_MAX_SCORE: Record<ExamId, number> = {
  neet: NEET_UG_PATTERN.sections.reduce((n, s) => n + s.questions, 0) * NEET_UG_PATTERN.marking.correct,
  "jee-main": JEE_MAIN_PATTERN.sections.reduce((n, s) => n + s.questions, 0) * JEE_MAIN_PATTERN.marking.correct,
};

export const EXAM_NAMES: Record<ExamId, { en: string; hi: string }> = {
  neet: { en: "NEET UG", hi: "NEET UG" },
  "jee-main": { en: "JEE Main", hi: "JEE Main" },
};

PATTERNS[JEE_MAIN_PATTERN.id] = JEE_MAIN_PATTERN;
PATTERNS[JEE_ADVANCED_PATTERN.id] = JEE_ADVANCED_PATTERN;
PATTERNS[JEE_MAIN_SECTION_B_PATTERN.id] = JEE_MAIN_SECTION_B_PATTERN;

/** What an IIT-JEE student's plan, missions, target score and estimate are about (profiles.jee_goal, migration 0070). */
export type JeeGoal = "main" | "advanced";
/** The choice at signup and in the profile: an exam, and for IIT-JEE its goal. */
export type PrepChoice = ExamId | "jee-advanced";
export const PREP_CHOICES: PrepChoice[] = ["neet", "jee-main", "jee-advanced"];
export const PREP_NAMES: Record<PrepChoice, { en: string; hi: string }> = { ...EXAM_NAMES, "jee-advanced": { en: "JEE Advanced", hi: "JEE Advanced" } };
/** Marks of both JEE Advanced papers together in 2026 (360 also in 2022–2025). */
export const JEE_ADVANCED_MAX = 360;
export const prepChoice = (exam: ExamId, goal: JeeGoal): PrepChoice => (exam === "jee-main" && goal === "advanced" ? "jee-advanced" : exam);
export function fromPrepChoice(x: unknown): { exam: ExamId; jeeGoal: JeeGoal } {
  return x === "jee-advanced" ? { exam: "jee-main", jeeGoal: "advanced" } : { exam: isExamId(x) ? x : "neet", jeeGoal: "main" };
}

export const isExamId = (x: unknown): x is ExamId => typeof x === "string" && (EXAMS as string[]).includes(x);
