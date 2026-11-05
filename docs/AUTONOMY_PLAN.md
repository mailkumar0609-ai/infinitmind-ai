# Student-side autonomy plan (Nov 6 2026)

Aim: the student only studies. Agents decide what, how much and when, explain why, and re-plan after every test.
Marks and answer keys stay code (rules 2 and 5). Admin tooling is secondary.

## The loop
Goal Agent (target score → strategy) → Study Agent (today's mission) → Marker (code) → Coach (mistakes, mastery)
→ Predictor (new score) → Goal Agent re-plans. Every decision is logged in `agent_events` and shown as "Why this".

## Phase 1 — done, no model key
- **Goal Agent** `src/lib/agents/goalAgent.ts`: target score (Today card) + prediction + marks lost per subject →
  status (ahead / on track / behind / stretch), marks needed per week, a reachable score when the goal is too steep,
  subject weights, mission size (20 → 25 when behind and studying ≥ 3 h), mock gap (7 → 5 days; 4 in the last 60 days).
  The Study Agent uses all of it; reasons appear in the mission's "Why this".

## Phase 2 — done, no model key
- **Weekly Review** `weeklyReview.ts`: "Your week" card on Today (missions, questions, accuracy, predicted score change
  since the Sunday snapshot, most improved concepts, next week's subject focus). Sunday job saves the snapshot.
- **Comeback** (in `studyAgent.ts`): 3+ missed days in a row → a 10-question mission on one topic; 1 missed day → 15.
- **Exam phase** (`goalAgent.ts` phase "revise", last 60 days): only studied concepts, up to 8 old mistakes per
  mission, a full mock every 4 days.
- **Mock Analyst** `mockAnalyst.ts`: from the last 3 full mocks → "Your exam rules" card (skip when unsure, stop quick
  guessing, time sink subject, finish the paper); the top 2 rules are repeated in "Why this" on mock days.
- Not done: a reminder at the student's usual study time (needs per-student send times; reminders go at one fixed time).

## Phase 3 — needs a working model key
- **Tutor agent with tools** (`agentLoop.ts`, `studyTools.ts`): after each test it explains the top 3 mistakes from
  NCERT, builds a practice set on them, and checks understanding with one follow-up question.
- **Lesson-on-demand**: a weak high-probability concept with no lesson gets one written and quality-gated.
- **Gap-filler**: too few approved questions on a high-probability concept → Generator drafts → quality gate.
- **Cheap model first**, expensive model only when checks fail.

## Phase 4 — the self-improving system (built Nov 6 2026)
| # | What | Where | Works now? |
|---|---|---|---|
| 1 | Digital twin: P(correct) per student × question; missions favour ~70% chance questions; "you should get about r of n right" | `src/lib/agents/twin.ts`, `student_ability` | Yes once a student has 20+ fitted answers |
| 2 | Self-tuning bank: weekly Rasch fit; difficulty, discrimination (against ability from the other questions), flags; broken / too-easy questions skipped in missions | `scripts/ml/irt_fit.py`, `question_stats` | Fits weekly; flags need 30+ answers per question |
| 3 | Forecast track record: public `/forecast-record`, rebuilt by the weekly pipeline from the backtest; a new paper is scored automatically | `holdout_summary.py --json`, `src/app/forecast-record` | Yes |
| 4 | Rule experiments: mission size and mock gap for students behind their goal; a winner only with 100+ per arm and a 95% interval above zero | `src/config/experiments.ts`, `scripts/ml/experiment_report.py`, `experiment_state` | Assigning now; decides with real students |
| 5 | Misconception agent: wrong options tagged by slip; the student's repeated slip (3+) → 3 questions on exactly that slip in the mission | `scripts/learning/tag_distractors.ts`, `misconceptionAgent.ts` | After the next pipeline run fills the tags |
| 6 | Tutor that teaches: report page opens the Socratic tutor on the most important mistake (concept gap first) | report page, `topMistake.ts` | Needs a model key |
| 7 | Fatigue: accuracy drop late in a sitting → "take a break at m minutes" in the mission | `fatigue.ts` | Needs 15+ answers in and after the first 30 minutes |
| 8 | Parents: predicted-score change + one supportive tip in the weekly email. Teachers: `/class` join code, class-level figures only, hidden under 5 students, shared items only when 3+ students share them | `notify.ts`, `classes.ts`, `src/app/class` | Yes |

## Phase 5 — Teaching Engine (Nov 6 2026)
- `src/config/prerequisites.ts`: original NCERT chapter dependency map (all 90 syllabus chapters; tested: real ids,
  same subject, no cycles).
- `src/lib/agents/teacher.ts`: root cause (deepest weak foundation behind a weak chapter), stages learn → practice →
  prove → retain, learning path. The Study Agent puts the root-cause concept first with the reason "X is weak because
  Y is weak". Today: "Your learning path" card (chain, stages, one next step: NCERT reader or a chapter test).
