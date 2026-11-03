# What runs by itself

InfiniteMind AI is built to run without anyone watching it. This page lists every automatic job, the checks that keep
it error-free, and the few things that still need a person.

## The jobs

| When | What | Where | If it fails |
|---|---|---|---|
| Every push / pull request | **CI**: applied migrations unchanged, lint, typecheck, all tests, production build, all Python tests | GitHub Actions `ci.yml` | Red ✗ on GitHub + GitHub email; Vercel still only deploys `main` |
| Every day 06:00 IST | **Study Agent**: weekly mock ready, today's mission for every student who may be tracked, reminder emails | Vercel cron → `/api/agent/daily` | Logged in `agent_runs`, admins emailed at once |
| Every day, right after | **Content Agent**: withdraw questions with bad answer statistics, check new cards, write up to `CONTENT_QUESTIONS_PER_RUN` new questions for high-probability sections — each goes live only if the quality gate passes | same route (`/api/agent/content` to run it by hand) | Same |
| Any time | **Student reports**: 2 different students report a generated question or card → it is withdrawn at once | report button on test reports and cards | — |
| Every Monday 02:00 IST, and whenever data or pipeline scripts change on `main` | **Data pipeline**: tests → question→line links → tiers and cards → NCERT Exemplar bank (official questions, practice only) → Physics/Chemistry past-paper drafts → line reading order (champion / challenger) → section study plan → topic forecast → safety gates → publish to the database → commit rebuilt files | GitHub Actions `pipeline.yml` (`npm run pipeline` locally) | Nothing is published; logged; GitHub email; shows in the weekly digest |
| Three times a day | **MCC update**: looks on mcc.nic.in for new final allotment PDFs (Round 2, Round 3, stray vacancy), reads them, rebuilds the college closing ranks, runs the data tests and pushes (Vercel then redeploys) | GitHub Actions `mcc-update.yml` | Run fails, GitHub email, nothing is committed: the site keeps the last good data. A new numbered round (4+) fails on purpose until its layout is added |
| Every Sunday 18:30 IST | **Parent reports** + **founder digest**: one email with what ran, what failed, students, content, AI spend, models in use, and a short *Needs you* list | Vercel cron → `/api/agent/weekly` | Logged, admins emailed |

Everything is recorded: `agent_runs` (every run), `llm_usage` (AI tokens per day and purpose), `active_models`
(which forecast is live and what it replaced), `/admin/quality` (all of it on one page).

## Checks that stop mistakes

- **Migrations**: `supabase/migrations.lock.json` holds a hash of every applied migration. CI fails if one is edited,
  deleted or renumbered. After applying a new migration to the database, run `npm run check:migrations -- --add`.
- **Pipeline gates** (`scripts/pipeline/run_pipeline.py`): nothing is published if tests fail, if links, lines or cards
  drop sharply, if any model's accuracy on past papers falls past its tolerance, if the line reading order stops
  beating plain section ranking, or if the models disagree about the target year. The loaders refuse a failed report.
- **Champion / challenger**: a new reading-order model replaces the live one only if it scores better on the test
  years (never used for tuning). The topic model picks its winner on validation years. A promoted model reaches the
  app through `active_models`, with no code change; `previous_version` records what it replaced.
- **Quality gate** for generated content (`src/lib/agents/qualityGate.ts`): hard checks + a blind solver that must
  agree with the key + a strict checker; afterwards student reports and answer statistics can take it back.
- **AI budget** (`src/lib/llmBudget.ts`): automatic jobs stop calling the AI when this month's tokens reach
  `LLM_MONTHLY_TOKEN_BUDGET` (default 3,000,000). The digest warns at 80%.

## One-time setup (about 10 minutes)

1. **GitHub secrets** (lets the pipeline publish): GitHub → repository → Settings → Secrets and variables → Actions →
   New repository secret, twice:
   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase → Project settings → API → Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` — same page, `service_role` / secret key
2. **Vercel environment variables** (besides the ones in `docs/DEPLOY.md`): `ADMIN_EMAILS` (who gets alerts and the
   digest), `CRON_SECRET`, `ANTHROPIC_API_KEY`, `LLM_MODEL`, optional `LLM_CHECK_MODEL`, `CONTENT_QUESTIONS_PER_RUN`
   (default 6), `LLM_MONTHLY_TOKEN_BUDGET` (default 3000000). Also set a monthly spend limit in the Anthropic console.
3. **GitHub notifications**: keep "Actions" email notifications on (GitHub → Settings → Notifications) so a failed
   pipeline reaches you even before the digest.
4. Run the pipeline once by hand: GitHub → Actions → Data pipeline → Run workflow.

## What still needs a person (and why)

- **Once a year, after NEET**: add the new paper's questions, the **official NTA answer key** and the topic tags. Keys
  must never be guessed (rule 5). Commit them and the pipeline does everything else: new links, new reading order,
  new forecasts for the next year, model comparison, publishing.
- **Accounts and money**: API keys, billing limits, the domain, email sending.
- **Legal**: privacy policy, grievance contact, parental-consent wording (DPDP Act).
