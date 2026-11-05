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
