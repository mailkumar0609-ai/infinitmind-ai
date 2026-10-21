# Build sessions

One session = one module, small enough to finish, test and commit in a sitting.
Tick each one when its tests pass and `docs/LOG.md` is updated.

## Phase 0 — Data + backtest
- [x] **S1 Project skeleton** — Next.js app, exam config, Marker agent + tests, agent stubs, Supabase schema, JSONL → SQL tool, docs
- [ ] **S2 Biology PYQ extraction** — papers 2005–2026 → `data/processed/biology_questions.jsonl` (format: `docs/DATA_FORMAT.md`), answer keys matched, review list
- [ ] **S3 Load into Supabase** — run the migration, import questions with `scripts/data/questions_to_sql.py`, upload diagrams to Storage
- [ ] **S4 NCERT Biology concept graph** — chapters + concepts (11 & 12), stable ids, approved by founder
- [ ] **S5 Concept tagging** — every PYQ tagged to concepts (`question_concepts`), founder spot-checks 10%
- [x] **S6 Backtest harness + frequency baseline** — rolling backtest 2018–2026, recall@K, Brier score
- [x] **S7 Better models** — Bayesian hierarchical, hazard, LightGBM, ensemble + calibration; write to `forecasts`

## Phase 1 — Biology MVP
- [ ] **S8 Auth + profiles** — Supabase email login, language choice, parental-consent flow
- [ ] **S9 Test player** — timer, question palette, mark-for-review, OMR-style mode, saves responses
- [ ] **S10 Submit + marking** — server route runs the Marker, stores result, report card screen
- [ ] **S11 Test builder** — chapter tests and 90-question Biology mocks from approved questions
- [ ] **S12 NCERT retrieval** — chunk + embed NCERT (bge-m3), search function
- [ ] **S13 Generator + review screen** — draft MCQs grounded on NCERT, admin approve/reject page
- [ ] **S14 Coach** — mistake diagnosis, cached explanations, concept mastery, 7-day plan
- [ ] **S15 Deploy** — Vercel + Supabase production, PostHog, Sentry, domain
