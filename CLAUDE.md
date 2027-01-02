@AGENTS.md

# InfiniteMind AI — rules for Claude

Solo-founder project: an agentic study app for NEET UG aspirants. Read `docs/PLAN.md` for the
product and `docs/LOG.md` for what was done last, before starting any task.

## Product rules (never break these)
1. **Full NEET: Physics, Chemistry, Botany, Zoology** (founder decision 2026-10-24; was Biology-only). Every
   feature works for all four subjects; subject lists come from `src/config/neetPattern.ts`, never hard-coded.
   Physics/Chemistry past-paper questions (1988–2026: `scripts/extract/physics_chemistry.py`,
   `scripts/extract/examgoal_papers.py`, `npm run db:load-physics-chemistry`) and the NEET 2026 Biology paper
   (`biology_2026_main.jsonl`) are imported as **drafts**; the loader
   approves only those whose text passed the damage checks (empty `review_reason` apart from the numbering note) and
   that have an answer. Questions with damaged formulas, formulas typed from the page image (not yet checked against
   the paper), a missing figure or no answer stay draft. Founder decision 2026-10-24: (superseded 2027-01-02, see below) NTA had not published a 2026
   key, so the key printed in the ExamGOAL PDFs is accepted as final for NEET 2026 and the 2026 re-exam.
   2027-01-02: NTA's own keys are now in `data/processed/official_keys.json` (2021, 2022, 2024, 2025, the 2026 re-exam; the cancelled
   2026 exam only has a provisional key) and win over any printed key (`scripts/data/apply_official_keys.py`).
   Founder decision 2026-10-25: a flagged question may go live after **two separate AI checks** against the page
   image (one rewrites the text and crops the figure, a second one compares it with the image again and must agree;
   `data/processed/pc_text_checks.jsonl`, applied by `scripts/data/apply_pc_checks.py`, figures in `public/diagrams/`).
   Answer flags (no answer, several answers) still keep it draft; the answer key is never changed by these checks.
   Founder decision 2026-12-30: **JEE Main added** (`profiles.exam`, `questions.exam`). JEE questions come only from
   official NTA papers with NTA's final key joined by question ID; they are shown as NTA's own pictures
   (`picture_only`), never retyped. AI features must skip `picture_only` questions, except
   the JEE solver (2027-01-02, `src/lib/agents/jeeSolver.ts`): it reads the picture without the key, and a solution is kept only when its
   answer equals the official key and a second check finds no mistake.
   IIT-JEE / JEE Advanced papers 2007–2026 (`exam = 'jee-advanced'`) come from jeeadv.ac.in with IIT's own answers; each question
   carries its year's marks (`marks_*`) and may have several correct options (`multi_correct`, `answer_multi`).
2. **Marking is deterministic code** (`src/lib/agents/marker.ts`). Never use an LLM to score.
3. **Exam rules live in config** (`src/config/neetPattern.ts`), never hard-coded in logic.
4. **Students only see `approved` questions and cards.** Generated content is saved as `draft` and approved
   **automatically** only when every quality check passes (`src/lib/agents/qualityGate.ts`: hard checks, a blind
   solver that agrees with the key, a strict checker); every automatic approval is marked `auto_approved`. Items are
   withdrawn automatically after 2 student reports or bad answer statistics (`src/lib/agent/content.ts`).
   Founder decision 2026-10-22 (no human reviewer). Founder decision 2026-10-29, strict bar for new questions and
   lessons: blind solve agrees with the key, numerical answers recomputed by code, a NEET-level comparison with 3 real
   past questions on the same topic (rejected if easier or off-pattern), and a link to an NCERT line. Past-paper questions are never auto-approved (except the clean
   imports in rule 1) or auto-withdrawn.
   NCERT Exemplar questions (`source = 'exemplar'`, official NCERT answers) go live from the checked bank
   (`scripts/data/exemplar_bank.py`) and can be withdrawn by student reports; they are practice only, never forecast input.
   Physics/Chemistry Exemplar (`scripts/data/exemplar_pc.py`): only single-correct MCQs whose text has no formula layout.
5. **Never guess an answer key.** No matching official key → `answer = null`, `needs_review = true`.
6. **No scraped or copyrighted content.** Only official NTA/CBSE papers, NCERT text, and original questions.
   Never copy coaching-institute solutions or modules.
   Founder decision 2026-10-29: for depth beyond NCERT (lessons, worked examples, NEET-level numericals) the app may
   also use NCERT Exemplar (all subjects) and the OpenStax books (College Physics 2e, Chemistry 2e, Biology 2e;
   their sources are CC BY-NC-SA 4.0), credited on every use with "Download for free at https://openstax.org"
   (`scripts/data/openstax.py`, table `depth_passages`).
   Nothing else; never coaching material.
   Mathematics doubts (JEE students, `src/lib/agents/mathsDoubt.ts`) have no NCERT text to cite: an answer is shown only when two
   separate AI solves agree in code (concepts: when a strict checker passes), labelled as AI-written, never as NCERT.
   Explanations of official questions (2027-01-02, `src/lib/agents/batchSolver.ts`): a blind solve that equals the official key and a check by a
   different AI model; shown as AI-written, never as NCERT.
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
