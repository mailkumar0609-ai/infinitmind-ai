# Open free beta: sign up as many students as possible

Founder decision 2026-11-09: no fixed 5-student pilot. Launch the free beta, then go to students (coaching centres, schools, friends of friends) and sign up as many as possible. Goal: find what breaks and what students want, before the Play Store closed test. Mixed phones.
Under-18s: parental consent first (the app's consent e-mail). Collect only what the app already collects.

## Before inviting
- [ ] Founder installed the latest Android APK and tried voice + Raise hand (Teach → Start class).
- [ ] Sign-in e-mail arrives in the Inbox (done 9 Nov); Resend key only in Supabase SMTP + Vercel.
- [ ] `/admin/quality` shows watchdog "ok"; AI budget cap LLM_MONTHLY_BUDGET_USD=68 (spend was $54.60 on 9 Nov).
- [ ] Lesson job 10 stays paused (lessons are built later). Ready chapters: Cell, Inheritance, Molecular Basis, Biotechnology,
      Chemical Bonding, Equilibrium, Current Electricity (3 lessons), Semiconductors (3 lessons).

## What to ask each new student (20 minutes, any day)
1. Sign up with e-mail link; finish onboarding. Did it feel clear?
2. Teach → Start class: finish one class. Was the teacher easy to follow? Was the voice clear?
3. Raise hand: ask one doubt by voice; ask the teacher to repeat once.
4. Do 10 practice questions. Any wrong or unclear question? (Report button.)
5. One thing you would change.

## Collect
- Short voice note or message per student; screenshots of anything broken.
- Log each issue in docs/LOG.md; fix the top 3 before the Play Store closed test (12 testers).

## Stop rules
- Any wrong answer key or unsafe/incorrect teaching → withdraw that item, note it, continue.
- Spend reaches the cap → AI features pause by themselves; do not raise the cap without checking `/admin/business`.

## Keep an eye on as the numbers grow
- AI spend (`/admin/business`): each new student's doubts and missions use the remaining ~$13; if it nears the cap, say so before raising it.
- Watchdog e-mails/pushes (it now also alerts when the AI account is out of credit).
- Resend free plan sends about 100 e-mails a day (3,000 a month); check before a big sign-up day.
