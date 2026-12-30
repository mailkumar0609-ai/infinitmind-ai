# Deploying InfiniteMind AI (S15)

After deploying, follow `docs/AUTOMATION.md` once (GitHub secrets, alerts) so everything runs by itself.

Target: the Next.js app on **Vercel** (Seoul region `icn1`, next to the database), the existing **Supabase** project as the database,
your own domain. Everything below is done in web dashboards; nothing needs a terminal except the last check.

## 0. Before you start

State checked 2026-10-29 (nothing to do here):
- All work is on `main`; CI (tests, typecheck, build, migration lock) passes on every push.
- The database has every migration 0001–0025 (0001, 0003, 0005 were run in the SQL Editor, so Supabase's migration
  list starts at 0002; their tables exist).
- Content is loaded by the GitHub "Data pipeline" workflow on every data push: 3,220 live Physics/Chemistry and
  ~2,030 Biology past-paper questions, 382 Exemplar questions, NCERT lines, cards and forecasts.
- Security advisors: only expected notices (server-only tables without policies, `vector` in `public`, four
  functions students may call that return only their own data or anonymous counts).

## 1. Vercel project

1. vercel.com → sign in with GitHub → **Add New… → Project** → import `mailkumar0609-ai/infinitmind-ai`.
2. Framework: Next.js (detected). Root directory: `/`. Build command and output: leave the defaults.
3. Region: `vercel.json` sets `icn1` (Seoul) because the Supabase project is in `ap-northeast-2` (Seoul). Each page
   makes several database calls, so the server must sit next to the database; students in India still get the page
   from Vercel's nearest edge. (If the database is ever moved to Mumbai, change it to `bom1`.)
4. **Settings → Environment Variables** (Production, and Preview if you use preview links):

   | Name | Value | Notes |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | from Supabase → Project settings → API | public |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page, `anon` / publishable key | public |
   | `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role` / secret key | **secret**: never paste anywhere else |
   | `APP_URL` | `https://your-domain` | links in emails |
   | `EMAIL_PROVIDER` | `smtp` for the pilot (Gmail), `resend` at launch | **required**: without it no parent-consent email goes out, so under-18 students cannot start (step 4) |
   | `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `465` | only with `smtp` |
   | `SMTP_USER` / `SMTP_PASS` | your Gmail / its 16-letter app password | only with `smtp`; secret |
   | `RESEND_API_KEY` | from resend.com | secret |
   | `EMAIL_FROM` | `InfiniteMind AI <your Gmail>` (pilot) or `<no-reply@your-domain>` | Resend: verified domain |
   | `NEXT_PUBLIC_GRIEVANCE_EMAIL` | your grievance contact | shown on the privacy page (DPDP Act) |
   | `ADMIN_EMAILS` | `mail.kumar0609@gmail.com` | who can open /admin |
   | `LLM_PROVIDER` | `anthropic` | |
   | `ANTHROPIC_API_KEY` | from console.anthropic.com | secret; set a monthly spend limit there |
   | `OPENROUTER_API_KEY` | from openrouter.ai/keys (with `LLM_PROVIDER=openrouter`) | secret; set a credit limit on the key |
   | `GEMINI_API_KEY` | from aistudio.google.com (only with `LLM_PROVIDER=gemini`) | secret; free tier is for testing only: Google may use prompts to improve its products |
   | `LLM_MODEL` | e.g. `claude-sonnet-5-5` | |
   | `RAZORPAY_KEY_ID` | `rzp_test_…` (later `rzp_live_…`) | payments; without it the Plans page says "Payments open soon" |
   | `RAZORPAY_KEY_SECRET` | from Razorpay → API Keys | server-only; checks the checkout signature |
   | `RAZORPAY_WEBHOOK_SECRET` | the secret you type when adding the webhook | server-only; webhook URL `https://www.infinitemindai.live/api/razorpay`, events `payment.captured`, `refund.processed` |
   | `LLM_FAST_MODEL` | e.g. `claude-haiku-5-5` | optional: cheaper model for explanation checks, the tutor's search rewrite and the study helper (falls back to `LLM_CHECK_MODEL`, then `LLM_MODEL`) |
   | `CRON_SECRET` | any long random string (e.g. from a password generator) | **secret**; lets the 6 am Study Agent run |
   | `NCERT_TEXT_MODE` | `extract` until NCERT gives permission, then `full` | short NCERT extracts + link to the official PDF (docs/COMPLIANCE.md) |
   | `CONTENT_QUESTIONS_PER_RUN` | `0` until you have checked a few generated questions, then `6` | daily AI-written questions |
   | `LLM_MONTHLY_TOKEN_BUDGET` | `3000000` | cap on AI use (automatic jobs and student AI features) |
   | `LLM_PRICE_IN_USD_PER_M`, `LLM_PRICE_OUT_USD_PER_M` | prices of your main model, USD per million tokens | optional: lets `/admin/business` show an estimated cost |
   | `LLM_MONTHLY_BUDGET_USD` | e.g. `20` | optional: AI calls stop when the estimated monthly cost reaches this (needs both prices) |

   Plan: Vercel **Hobby** (free) is for non-commercial use; move to **Pro** before you charge students.

5. **Deploy**. The first build takes a few minutes. Open the `*.vercel.app` link it gives you.

## 2. Domain

1. Vercel → Project → **Settings → Domains** → add `your-domain` (and `www.your-domain`).
2. At your domain registrar, add the DNS records Vercel shows. HTTPS is automatic.
3. Change `APP_URL` to the final domain and redeploy.

## 3. Supabase settings for the live site

Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://your-domain`
- **Redirect URLs**: add `https://your-domain/**` (keep `http://localhost:3000/**` for local work).

Supabase → **Authentication → Rate Limits**: emails per hour ≥ 30 (needs custom SMTP, step 4).

Supabase → **Database → Backups**: check daily backups are on (paid plans) or export weekly
(Database → Backups → download) while on the free plan.

## 4. Email (sign-in links and parent consent)

Gmail SMTP is fine for testing but not for real students (daily cap, spam filters). For launch:
1. resend.com → add and verify `your-domain` (DNS records) → create an API key.
2. Supabase → Authentication → Emails → **SMTP Settings**: host `smtp.resend.com`, port `465`,
   user `resend`, password = the Resend API key, sender `no-reply@your-domain`.
3. Same API key in Vercel as `RESEND_API_KEY` (the app sends parent-consent emails itself).
4. **Put the sign-in code in the email** (needed even with Gmail SMTP). Supabase → Authentication → Emails →
   **Templates → Magic Link**. Supabase's default email has only a link. On phones the link often opens inside the
   Gmail app's own browser, and the sign-in then fails because it started in Chrome. The 6-digit code works anywhere.
   Subject: `Your InfiniteMind AI sign-in code`. Body:
   ```html
   <h2>Sign in to InfiniteMind AI</h2>
   <p>Your sign-in code: <strong>{{ .Token }}</strong></p>
   <p>Or tap this link on the same phone or computer where you asked for it: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
   <p>The code and link work once and expire soon. If you did not ask for this, ignore this email.</p>
   ```
   (Tested 2026-10-23: code sign-in and link sign-in both work with this template.)

## 5. Check it works

```powershell
curl https://your-domain/api/health
```
should return `{"ok":true,"configured":true,"database":true,"email":true,"cron":true,...}`. `email: false` means
parent-consent emails cannot go out (step 4); `cron: false` means `CRON_SECRET` is missing (the daily jobs will not run). Then, on your phone:
sign in → onboarding (18+) → Practice tests → start a paper → submit → report card → 7-day plan.
Repeat once as an under-18 student with a second email to check the parent-consent email arrives.

## 6. Monitoring (optional, later)

- **Uptime**: any free uptime service pinging `/api/health` every 5 minutes, alerting your email.
- **Errors**: Vercel → Project → Logs shows server errors. Sentry can be added later; it needs its own account
  and a change to the security headers in `next.config.ts` (allow its ingest URL in `connect-src`).
- **Analytics**: not added on purpose. Most students are under 18; under the DPDP Act, tracking them needs
  verifiable parental consent, and behavioural tracking of children is restricted. If you add analytics later,
  keep it cookie-less and aggregate, enable it only for consented accounts, and update the privacy notice first.

## 7. Study Agent schedule

`vercel.json` schedules `/api/agent/daily` at 00:30 UTC (06:00 IST) every day (missions + reminder emails) and
`/api/agent/weekly` at 13:00 UTC on Sundays (18:30 IST, parent progress emails). Vercel calls it with
`Authorization: Bearer <CRON_SECRET>`; without the secret the route answers 401. Check Vercel → Project → **Cron Jobs**
after the first deploy. Students who open the app before the run still get their mission (it is made on the spot).

## 8. What changes in production

- The security headers in `next.config.ts` (CSP, HSTS, no framing) apply automatically.
- `robots.txt` lets search engines see only the home and privacy pages.
- Do not run the local Postgres test scripts against production.
