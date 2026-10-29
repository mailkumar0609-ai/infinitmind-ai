# InfiniteMind AI — product plan (short)

Full plan: the "NEET Agentic AI — Development Plan" doc in Claude (claude.ai artifact).
This file keeps the decisions Claude Code needs while building.

## What it does
1. **Predict** — rank NCERT concepts by probability of appearing in the next NEET paper.
2. **Generate & assemble** — practice MCQs and mocks in the predicted mix (approved questions only).
3. **Evaluate & mark** — NTA rules: +4 / −1 / 0, bonus questions +4 to everyone.
4. **Feedback** — explain mistakes from NCERT, find the weak concept, plan the next 7 days.

## Scope and timeline (solo build)
| Phase | Dates | Outcome |
| --- | --- | --- |
| 0 Data + backtest | Nov – mid-Dec 2026 | Biology PYQs 2005–2026 digitised and tagged; forecast beats the frequency baseline |
| 1 Biology MVP | mid-Dec 2026 – mid-Feb 2027 | Test player, Marker, Coach; 1,500 approved Biology questions |
| 2 Free NEET beta | mid-Feb – Apr 2027 | 100 students, weekly full 180-question mocks (all four subjects) |
| 3 Forecast vs actual | May 2027 | Publish the comparison after NEET 2027 |
| 4 Paid launch | Jun – Aug 2027 | For the NEET 2028 batch |

**Founder decision 2026-10-24:** full NEET from now on (Physics, Chemistry, Botany, Zoology), not Biology first.
Physics/Chemistry past papers 1988–2026, NCERT Physics/Chemistry text, checked tags and per-subject forecasts are in;
every screen works for all four subjects (subject lists from `src/config/neetPattern.ts`).

## Architecture
Student app → orchestrator (API routes) → agents: Forecaster, Generator, Test builder, Marker, Coach
→ shared data in Supabase (question bank, NCERT concept graph, student mastery).

## Prediction engine
LLM extracts features (tags, styles, NCERT signals, embeddings) → own models predict:
frequency baseline → Bayesian hierarchical → hazard ("due" topics) → LightGBM → ensemble + calibration.
Proved by a rolling backtest (train to year N, predict N+1). Metrics: recall at top-K, Brier score,
expected marks covered. A model stays only if it beats the baseline.

## Exam pattern (2026)
180 compulsory MCQs (Physics 45, Chemistry 45, Botany 45, Zoology 45), 720 marks, 180 minutes,
+4 / −1 / 0. Pen-and-paper OMR. Pattern is config: `src/config/neetPattern.ts`.

## How we work
Founder + Claude. Claude (chat) plans each session and writes the prompt; the founder runs it in
Claude Code in this repo, reviews, commits, and pastes the report back. Session list: `docs/SESSIONS.md`.
