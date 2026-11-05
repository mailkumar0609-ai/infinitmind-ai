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

## Phase 2 — next, no model key
- **Weekly review agent**: every Sunday compares this week's prediction with last week's, says what moved and why,
  and resets the week's subject focus. Shown on Today and in the weekly email.
- **Comeback agent**: missed days → shorter missions, a reminder at the student's usual study time, never guilt.
- **Exam-phase switch**: last 60 days move from learning new chapters to revision and mocks automatically.
- **Mock analyst**: after each full mock, time per section, guesses, negative marks → next week's rules (e.g. "skip
  when unsure in Physics").

## Phase 3 — needs a working model key
- **Tutor agent with tools** (`agentLoop.ts`, `studyTools.ts`): after each test it explains the top 3 mistakes from
  NCERT, builds a practice set on them, and checks understanding with one follow-up question.
- **Lesson-on-demand**: a weak high-probability concept with no lesson gets one written and quality-gated.
- **Gap-filler**: too few approved questions on a high-probability concept → Generator drafts → quality gate.
- **Cheap model first**, expensive model only when checks fail.
