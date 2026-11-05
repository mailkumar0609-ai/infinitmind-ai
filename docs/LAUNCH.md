# Launch checklist (Nov 5 2026)

Tick each line before real students sign in. "You" = founder; the rest is already in code.

## Must do (blocks launch)
- [ ] A model key works (Bedrock or Anthropic) and `/api/health` shows `"ai": true`.
- [ ] Vercel env vars set (docs/DEPLOY.md), including `CRON_SECRET`, `EMAIL_PROVIDER` and the three spend vars
      `LLM_PRICE_IN_USD_PER_M`, `LLM_PRICE_OUT_USD_PER_M`, `LLM_MONTHLY_BUDGET_USD`.
- [ ] A working support mailbox (info@infinitmindai.co.in) listed on /contact and in the privacy notice.
- [ ] Supabase: paid plan or weekly manual export (docs/OPERATIONS.md); custom SMTP; auth emails per hour >= 30.
- [ ] NCERT text decision (docs/COMPLIANCE.md): permission requested, or `NCERT_TEXT_MODE=extract`.
- [ ] Lawyer read of privacy notice and terms (under-18 consent flow, refund page).

## Rate limits (Vercel Firewall, no code needed)
Vercel → Project → Firewall → Rules → add "Rate limit":
- `/api/*` except `/api/health`: 60 requests per minute per IP, action "Too many requests".
- `/login`, `/signup`: 20 per minute per IP.
- `/api/razorpay`: leave unlimited (Razorpay calls it), it verifies the signature itself.
In code: `/api/me/export` allows 3 downloads per 10 minutes per student (src/lib/rateLimit.ts, one server instance only);
login failures are counted in table `login_failures`; consent emails are capped at 3 per student per day.

## Students' rights (in the app now)
- Profile → "Download my data (JSON)" = `/api/me/export` (access).
- Profile → "Delete my account" removes the sign-in and cascades profile, consents, attempts and answers (erasure).
- Parent can withdraw consent from the link in the consent email.

## Monitoring
- Uptime service pings `/api/health` every 5 minutes (503 when the database is down).
- `/admin/business` shows AI spend; a red banner appears on every admin page when AI calls are stopped.
- Vercel → Logs for server errors; table `app_errors` for errors the app caught.

## After launch, week 1
- Open the signed-in screens on a real phone at 320 and 390 px, light and dark; test a quiz with the connection cut mid-way.
- Check /admin/quality daily: reports, withdrawn items, answer statistics.
