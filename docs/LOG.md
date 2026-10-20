# Build log

Newest entry first. Each entry: what changed · what's next · anything unsure.

## 2026-10-20 — Renamed project to InfinitMind AI (infinitmind-ai)

## 2026-10-20 — S1 Project skeleton
**Done**
- Next.js 16 (App Router, TypeScript, Tailwind) app with a placeholder home page.
- `src/config/neetPattern.ts`: NEET UG 2026 pattern + 90-question Biology mock pattern, as config.
- `src/lib/agents/marker.ts`: deterministic marking (+4/−1/0, bonus, missing keys, duplicate and unknown
  responses, per-subject and per-chapter tallies, accuracy, attempt rate, time). 10 Vitest tests pass.
- Typed stubs for Forecaster, Generator, Test builder, Coach. Provider-agnostic `src/lib/llm.ts`.
- `supabase/migrations/0001_init.sql`: syllabus, papers, questions, options, tagging, NCERT chunks
  (pgvector), profiles, tests, attempts, responses, mastery, forecasts, with Row Level Security.
  Tested on Postgres 16: students see only approved questions and cannot edit their own scores.
- `scripts/data/questions_to_sql.py`: validates question JSONL and writes an idempotent SQL import.
- Docs: CLAUDE.md rules, PLAN, SESSIONS, DATA_FORMAT.

**Next**
- Founder: create GitHub repo + Supabase project (Mumbai), run the migration, fill `.env.local`.
- S2: extract Biology questions from 2005–2026 papers.

**Unsure**
- NEET 2027 pattern not announced yet; re-check `neetPattern.ts` against the NTA bulletin.
