# Operations: monitoring, backups, staging, security (Oct 25 2026)

## Monitoring (built)
- **Uptime:** `/api/health` returns 200 when the app is configured and the database answers, and 503 otherwise. It
  never returns data. Point an uptime service at it every 5 minutes (for example UptimeRobot or Better Stack, free
  plans); that is a founder action after the deploy.
- **Server errors:** every error Next.js catches on the server goes to `app_errors` (`src/instrumentation.ts`,
  migration 0024). It stores only the path without its query string, the method, the route kind, the digest and the
  first 500 characters of the message. It never stores user ids, headers or cookies.
  - The daily job emails the admins when there are ≥ 50 errors in 24 hours, and deletes rows older than 30 days.
  - The weekly founder report shows the week's count and the paths that failed most.
- **Jobs:** every scheduled job is logged in `agent_runs`. Failures email the admins, and the weekly report lists
  them. A failed data pipeline is logged as well.

## Tests
- CI runs on every push: migrations unchanged, lint, typecheck, unit tests, build, Python tests.
- **End-to-end smoke test** (`npm run test:e2e`, `scripts/e2e/smoke.mjs`): starts the built app in a real browser and
  checks that the public pages render, that 9 student pages send a signed-out visitor to `/login`, and that the health
  check is well formed. CI runs it once the repository secret `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set (the public
  publishable key, `sb_publishable_…`, from Supabase → Project settings → API keys).
- **Not covered yet:** signed-in journeys (sign-up, taking a test, the report, cards). They need a test account on a
  staging database (below).

## Backups (founder)
- Supabase takes **daily backups on paid plans** (Pro: 7 days kept; point-in-time recovery is an add-on). Check the
  plan under Supabase → Database → Backups. On the free plan there are no downloadable backups; move to Pro before
  real students sign up.
- Practise a restore once (restore into a new project, run the e2e test against it), and write the date here.
- The repository holds every migration and all derived data (`data/processed/`), so the schema and content can be
  rebuilt. Student data (attempts, mastery, consent) exists only in the database backups.

## Staging (founder decision: it costs money)
- Today every migration is applied to the live database directly. Before launch, set up a staging copy, either a
  Supabase branch (paid) or a second free project:
  1. Apply migrations there first.
  2. Run the e2e test and the signed-in tests there.
  3. Then apply them to live.

## Security review (Oct 25 2026)
- **Supabase advisors:**
  - Five server-only tables have RLS on and no policies, which is intended: only the service role uses them.
  - Four `security definer` functions can be called by signed-in users; all four were checked and are scoped
    (`attempt_accepts`, `can_track` and `my_mock_rank` check `auth.uid()`; `mock_histogram` returns counts only once
    a mock has ≥ 20 results).
  - The `vector` extension sits in the public schema (low risk).
  - **To do (founder, 1 minute):** turn on leaked-password protection in Supabase → Auth → Password security, if
    password sign-in is enabled.
- The service-role and Anthropic keys are server-only (`.env.local`, Vercel env, GitHub secrets) and never committed.
  CI does not use them.
