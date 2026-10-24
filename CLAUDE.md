@AGENTS.md

# InfinitMind AI — rules for Claude

Solo-founder project: an agentic study app for NEET UG aspirants. Read `docs/PLAN.md` for the
product and `docs/LOG.md` for what was done last, before starting any task.

## Product rules (never break these)
1. **Biology-only MVP** (Botany + Zoology) until NEET 2027. Don't build Physics/Chemistry features yet.
   Founder decision 2026-10-24: Physics and Chemistry past-paper questions (1988–2026) are in the database as
   **drafts** (`scripts/extract/physics_chemistry.py`, `scripts/extract/examgoal_papers.py`, `npm run db:load-physics-chemistry`). Students see none of them;
   their text often has damaged formulas (`review_reason`), so none may be approved without checking against the paper.
2. **Marking is deterministic code** (`src/lib/agents/marker.ts`). Never use an LLM to score.
3. **Exam rules live in config** (`src/config/neetPattern.ts`), never hard-coded in logic.
4. **Students only see `approved` questions and cards.** Generated content is saved as `draft` and approved
   **automatically** only when every quality check passes (`src/lib/agents/qualityGate.ts`: hard checks, a blind
   solver that agrees with the key, a strict checker); every automatic approval is marked `auto_approved`. Items are
   withdrawn automatically after 2 student reports or bad answer statistics (`src/lib/agent/content.ts`).
   Founder decision 2026-10-22 (no human reviewer). Past-paper questions are never auto-approved or auto-withdrawn.
   NCERT Exemplar questions (`source = 'exemplar'`, official NCERT answers) go live from the checked bank
   (`scripts/data/exemplar_bank.py`) and can be withdrawn by student reports; they are practice only, never forecast input.
5. **Never guess an answer key.** No matching official key → `answer = null`, `needs_review = true`.
6. **No scraped or copyrighted content.** Only official NTA/CBSE papers, NCERT text, and original questions.
   Never copy coaching-institute solutions or modules.
7. **All LLM calls go through `src/lib/llm.ts`** so the provider can be swapped in one place.
8. **Minors' data:** collect the minimum; parental consent before tracking under-18s (DPDP Act).
9. **Forecast language:** "high-probability topics", never "questions that will come".

## Code conventions
- TypeScript strict, Next.js App Router in `src/app`, shared types in `src/lib/types.ts`.
- Agents are plain async functions in `src/lib/agents/` with typed input/output.
- Database: Supabase Postgres. Every schema change is a new numbered file in `supabase/migrations/`.
  Never edit a migration that has already been run. After applying one, lock it: `npm run check:migrations -- --add`.
- Derived data: run `npm run pipeline` (all stages + safety gates), not single scripts; GitHub runs it weekly and
  publishes. What runs by itself: `docs/AUTOMATION.md`.
- Offline data / ML jobs are Python in `scripts/` (pandas, scikit-learn).
- Question data hand-off format: `docs/DATA_FORMAT.md` (JSONL).
- Secrets only in `.env.local` (never committed). `SUPABASE_SERVICE_ROLE_KEY` and `ANTHROPIC_API_KEY` are server-only.

## Before you say a task is done
- `npm test` passes, `npm run typecheck` passes, `npm run build` passes, `npm run check:migrations` passes
  (CI runs all of these on every push).
- Python changes: `python scripts/data/test_questions_to_sql.py` (and any new tests) pass.
- Add a dated entry to `docs/LOG.md`: what changed, what's next, anything unsure.
