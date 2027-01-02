# Build log

Newest entry first. Each entry: what changed · what's next · anything unsure.

## 2026-11-10 — ROOT CAUSE of Android voice never listening: plugin stop() never resolves

- Found by reading the speech-recognition 7.0.1 Android source: `stop(call)` calls stopListening() but never `call.resolve()`.
  `useListen` did `await stt.stop()` before opening the mic, so the turn hung forever there: the button said "listening"
  (set on tap) but the microphone was never opened, no timers ran, nothing was heard. This also explains the earlier "nothing
  happens" and the raise-hand "not listening" reports in the app.
- Fix: stop() is fire-and-forget (never awaited); checkPermissions guarded with an 8 s timeout. Founder's screenshot
  (Ask a doubt, "Listening… speak now", spoke "nucleotide", 20 s, nothing) matched exactly.
- Not yet tested on the phone after this fix: founder to tap Speak and say a short sentence.

## 2026-11-10 — Android Speak: still no words → phone speech dialog fallback + "Voice check" line

- Founder after the reliable-mode change: mic shows, no words appear. Cause not yet known (needs the phone's reply).
- `useListen` now records a short trace of the last turn ("0.0s start native · 0.3s mic open · 20.0s nothing heard" or
  "error: …") shown as "Voice check: …" under the doubt box when nothing was heard, so the failure can be read off a
  screenshot. After a turn that heard nothing, the next tap uses the phone's own speech dialog (plugin `popup: true`, the
  Google speech screen), which brings its own permission/engine handling and is the most reliable path on Android.
- Next: founder sends a screenshot of the "Voice check" line.

## 2026-11-10 — Speak shows "listening" but hears nothing (Android): reliable recognizer mode

- Symptom (founder): after tapping Speak the button turns blue and says listening; speaking writes nothing, no reply.
- Cause found in the plugin source (speech-recognition 7.0.1): with `partialResults: true` the start() call resolves at once
  and every recognizer error (busy, network, no service) is swallowed, since the call is already answered; the app waited for
  events that never came. Fix: the native path now uses `partialResults: false` (the phone's recognizer ends the turn when the
  student stops talking and returns the whole question); real recognizer failures show as "mic: <reason>" and Raise hand
  asks again. Live words while speaking are given up on Android for reliability; the browser keeps live words.
- The Android app without the speech plugin (old APK) used to fall back to the WebView's web speech, which opens the mic and
  hears nothing. It now says "Voice needs the latest version of the app" and the typed box stays.
- Not tested on a phone here. Founder: tap Speak, say a doubt, and tell me what appears (the words, or a "mic: …" line).

## 2026-11-10 — Speak: shows listening at once; says when the browser cannot listen

- Founder: tapping Speak in "Ask a doubt" does nothing. Code traced: web and Android paths both start the mic and show the
  red dot, so the cause could not be reproduced here (no microphone). Possible silent paths fixed: the button now shows
  "listening" the moment it is tapped (covers the Android permission prompt), and a browser that cannot listen shows the
  "type it instead" message instead of silence.
- Still to confirm on the founder's phone: tap Speak → does the label change to "Done, ask it"? If not, the page is old
  (hard refresh / reinstall the APK).

## 2026-11-10 — Speak button in "Ask a doubt", bug sweep

- Speak in the class doubt box (and Say-the-answer in quick questions): since listening now continues through pauses, a
  second tap ("Stop") called `mic.stop()`, which throws away what was heard, so the doubt was never asked. A second tap now
  calls `mic.finish()` (keeps the words and asks); button reads "Done, ask it" / "Done speaking". Quick question: saying
  nothing now shows "not caught" instead of nothing.
- Daily missions crashed for some students ("[teach] … reading 'section_id'", 4 times in 2 days): teachServer read the
  focus chapters' NCERT lines with `.limit(4000)`, but the database returns 1000 rows per request, so a picked line could
  be missing. Now pages through all lines, and drops any picked line without its text.
- Found, not code: every student doubt today failed with Anthropic "credit balance is too low" (Vercel runtime errors
  15:03 UTC). Doubts / Ask / Raise-hand answers do not work until the API account has credit or the provider is switched.
- Older errors already fixed: e-mail 535 (now Resend). Supabase logs: no Postgres errors.

## 2026-11-09 — Raise hand listens live and answers without silence

- Founder: in the app, Raise hand did not catch the question properly and the reply did not feel real-time.
- `useListen` rewritten: the student's words appear live while speaking (Android: speech-recognition `partialResults` +
  `listeningState` events; browser: `continuous` + interim results). The turn ends after a 1.8 s pause, on Done, or after
  9 s of silence; a short pause mid-question no longer cuts it off (before: the browser stopped at the first pause, and
  Android gave no text until the end, losing it on Done). The microphone waits 250 ms after the teacher's voice and clears
  a busy recognizer first; timers start only once the mic is open (not during the permission prompt).
  Android detail (plugin 7.0.1 source): "stopped" comes before the final words, so 700 ms grace before ending the turn.
- If the NCERT answer takes more than 6 s the teacher says "Almost there…" so there is no silence.
- Vikram Sir: Hindi teacher lines changed to the masculine form (सुन रहा हूँ, बताता हूँ, …), "his sentence", 👨‍🏫.
- Not tested on a phone here: founder to test Raise hand in the Android app and on Chrome.

## 2026-11-09 — Classes play continuously, with Pause / Play

- Founder: the class should run to the end by itself, no Next presses, with a pause. ClassPlayer: `playing` (on by default,
  replaces the old Auto-play toggle). After each step the class moves on by itself; it waits only for a quick-question answer,
  a raised hand, an open doubt, or Pause. Think-first questions still pause 7 s, then the answer. Without voice each step stays
  for about its reading time. Pause stops the voice; Play reads the current step again. Next stays as a manual skip.
- After a doubt the class says "back to class" and goes on (was: read once and stop).
- Not tested by hand while logged in (no student login here): founder to try one class.

## 2026-11-09 — The AI teacher is "Vikram Sir" (male voice)

- Founder decision: teacher name Vikram Sir / विक्रम सर, male voice. `TEACHER` in src/config/content.ts; every class opens
  "Hello, I'm Vikram Sir. …" (en/hi). Voice choice (`voiceScore`, tested): language first (Indian English / Hindi), then a male
  voice by name (Microsoft Prabhat/Ravi/Madhur/Hemant, Apple Rishi, Android codes -end-/-ene-/-hid-/-hie-), then natural voices.
  Android app: picks a voice index from the phone's TTS list (getSupportedVoices). Browsers don't report gender, so a phone
  with no male voice keeps its default voice.
- Unsure: the Android voice codes are best knowledge; check on the founder's phone during the Android test.

## 2026-11-09 — Sign-in options decision

- Founder asked for Google sign-in now, phone later. Google sign-in already exists (web + Android Custom Tab, OAuth app in production, 3 Nov).
- Phone OTP is parked: needs an SMS provider in Supabase and India DLT registration (start that first, it is slow), then a phone step in login/signup and an audit of e-mail assumptions (reminders, parent-consent check, export).

## 2026-11-09 — Beta note on Teach page; pilot plan

- Teach page shows a "Beta" note (en/hi) that classes cover a few chapters; `docs/PILOT.md` is the beta checklist.
- Founder decision: no fixed 5-student pilot; launch, then sign up as many students as possible in person. Next: founder's Android test.

## 2026-11-09 — E-mail moved to Resend (app mail and Supabase Auth mail)

- Domain infinitmindai.co.in verified in Resend. App mail (reminders, consent, alerts): Vercel `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`.
- Login, sign-up and password-reset mail is sent by Supabase Auth with its OWN SMTP (Authentication → SMTP Settings), not by the app:
  smtp.resend.com:465, user `resend`, password = the Resend API key. It had failed with 535 ("admin@ has been restricted", then
  "credentials invalid" until the key was pasted correctly). Confirmed working: sign-in link delivered.
- Next: delete the first Resend key (shared in chat); same key must stay in Supabase SMTP and Vercel. Check Spam placement.

## 2026-11-09 — Watchdog now catches an AI account with no credit

- Found while testing the lesson job: every call was refused with 400 "credit balance is too low", yet the job reported ok
  and nothing alerted. `watchdog.ts` adds issue `ai_no_credit` (critical) when any job run in the last 12 hours mentions
  it; fix text points to console.anthropic.com billing / the funded organization's key. Test added.
- Founder decision 2026-11-09: the $20 credit is for launch, not lesson building. Lesson job 10 stays PAUSED (cron.alter_job) and lessons are built later; launch goes ahead with the lessons already approved.

## 2026-11-06 — Question generation switched on (6/day, thin chapters first) and debugged live

- Founder: "tell me to" → CONTENT_QUESTIONS_PER_RUN = 6 in Vercel; /api/agent/content also accepts NUDGE_SECRET so it can
  be run on demand (pg_net from Supabase). Runs reviewed by hand, fixing what they showed:
  1. 0 drafts, "not valid JSON": Gemini 2.5 thinking tokens count against maxOutputTokens → `geminiOutputLimit()` adds
     6,000 tokens of thinking room on top of every caller's visible limit (also fixes cut-off checker / explainer replies).
  2. Gemini JSON mode returns a bare list → `extractJson` reads the whole reply first and wraps a list (4 shape tests).
  3. A correct numerical (0.8 N) was blocked by "the correct option's words do not appear in the evidence" — that rule
     now skips questions with a calc (their value is recomputed by code instead).
  4. Too easy (recall / comprehension; the level check rejected every one): the generator now sees 3 real NEET
     questions of the chapter as the LEVEL to match (never to copy; official NTA papers, rule 6), and Physics/Chemistry
     sections are generated "hard", direct style, at least 2 of 3 numerical with multi-step values and slip-based
     distractors. MAX_CALLS 8 per run; the run summary lists why drafts were dropped.
- Last run (phy11-ch09 Fluids): real NEET-type numericals. The gate caught two wrong AI keys by recomputing: Stokes
  terminal velocity 6.22 cm/s (AI key 7.1) and capillary pressure 2T·cosθ/r = 576 Pa (AI key 720, cos θ forgotten);
  the checker caught a radius-ratio question that needs the fluid density it never gives. 0 live so far — correct.
- Gemini 503 "high demand" ends a run early sometimes (transient). Daily run continues at 06:00 IST.

## 2026-11-06 — Physics & Chemistry depth: verified worked solutions, thin chapters first

- Founder chose item 3. Facts first: P 1,706 / C 1,710 live questions (B 2,414); 127 P/C drafts all have real defects
  (figures, broken formulas) and stay hidden. Real gaps: **no worked solution for any question** (question_explanations
  empty; Explain only on demand) and thin chapters (Mech. Properties of Solids 13, Fluids 21, Practical Chemistry 10,
  Redox 31, Magnetism 33). The content agent has written nothing: CONTENT_QUESTIONS_PER_RUN is 0 (DEPLOY.md: keep 0
  until generated questions have been checked).
- **Solutions agent** `src/lib/agents/solutions.ts` (7 tests) + `src/lib/agent/solutionsServer.ts` + /api/agent/solutions
  + pg_cron `solutions-at-night` (migration 0046, every 10 min 23:30–06:30 IST so it never competes with students' AI help):
  - calculation questions (3+ number options, symbol or formula options): the photo-doubt solver — model writes steps,
    CODE evaluates every step, every number must be in the question or a standard constant, result must match exactly
    one option — and it is saved ONLY if that option is the OFFICIAL key (one retry with the code's finding);
  - concept questions: the NCERT-grounded explainer with its separate second check;
  - most-asked chapters first; stops at half the month's AI budget; a rate limit / outage ends the run (never counted
    against the question); a genuine refusal is not retried for 30 days.
  - First live run (40 questions): 7 saved — checked by hand: potentiometer emf ratio (l1+l2)/(l1−l2) = 3:2, balance
    length E2·L1/E1 = 60 cm, 10-part wire 50 + 2 = 52 Ω, all correct. 25 "failures" were Gemini 429s (fixed: now
    transient, records deleted); 8 genuine refusals (NCERT does not support the key, no option matched) stay hidden.
- **Report**: "Worked solution · ✓ every number calculated by code, answer = official key" or "Why this is the answer · ✓
  from NCERT, checked twice", open on wrong/skipped questions, no tap and no AI quota; English for now (labelled).
- **Thin chapters first** in the content agent: `thinness(live, NEET weight)` (2 tests) ranks sections of chapters with
  too few live questions for how often NEET asks them ahead of the forecast. Generation itself stays OFF until the
  founder turns it on (CONTENT_QUESTIONS_PER_RUN) — every generated question still passes the strict gate.
- Next: Hindi solutions; after a week, check the refusal reasons per chapter for anything systematic.

## 2026-11-06 — Real exam-day practice (exam skills)

- Founder chose item 2. Pure `src/lib/agents/examSkills.ts` (8 tests), server `src/lib/agent/examSkillsServer.ts`.
- **"Not sure" is now captured**: the player's NEET-style "Mark for review" flag (responses.marked_for_review) flows into
  marking results as `marked: true` (pass-through only; never used in scoring — marker tests unchanged).
- **Exam skills card in every report of 45+ questions**: marks the paper had in it from technique alone — wrong answers
  in under 15 s (each skip saves −1), marked answers that together cost marks, and time sinks (wrong after 3+ min) while
  questions at the end were blank (≈ marks at the student's own pace and accuracy, labelled as an estimate).
- **/mock/strategy — your exam-day plan** from the last 3 full mocks: subject order by marks per minute, minutes per
  subject (170 min shared by the student's own pace + 10 min review) with clock checkpoints from 2 pm, a first-pass
  move-on limit (1.5 × median seconds on right answers, 45–150 s), attempt-or-skip rule for marked answers from their
  own hit rate (NEET +4/−1 pays above 20%; we use 25%), and a quick-guess rule. Own odds table (normal / marked / <15 s).
- **Pace drill**: 20 never-seen-in-30-days questions from chapters with ≥60% accuracy (3+ answers), mixed by chapter,
  45 s each (15 min) — speed and the move-on habit, not new learning. `createQuestionListTest` takes minutes/question.
- Mission card on mock days: "Mock today: read your exam-day plan first". EN + HI.

## 2026-11-06 — Teach first: the mission teaches the student's own mistakes before testing them

- Founder chose item 1 of "what next". Pure `src/lib/agents/teachFirst.ts` (6 tests), server `src/lib/agent/teachServer.ts`,
  migration 0045 (daily_missions.teach jsonb + teach_seen_at; applied, locked), wired into the 06:00 mission job.
- Built with every non-mock mission, from approved material only (no LLM, no invented text):
  - **NCERT lines** behind the student's own wrong answers (last 30 days) in today's focus chapters, most missed then
    most asked first; with no mistakes there, the most-asked gold/high/core lines not yet mastered. Max 3; a line taught
    in the last 6 days is not repeated; mastered lines skipped. Each with section, "asked in N NEET papers", "you missed
    this N times", the approved revision card (Quick check, tap to see the answer) and a Read-the-chapter link.
  - **Worked example**: the student's newest wrong answer on those lines — approved question, official key, 4 options;
    their choice in red, the right one in green, and "The answer comes from this NCERT line".
  - **Trap tip** when the misconception agent found a repeated slip (8 fixed tips: sign, power of ten, ½/2, reciprocal,
    π, square, NOT/EXCEPT, correct-combination).
  - **Re-check**: lines taught 3–6 days ago get one fresh, never-seen question each (max 2) inside the mission.
- Mission card: "Learn first · about 2 minutes" with what is inside and a big Learn first button; Start becomes "Skip to
  the questions" until it is opened. /today/learn shows the lesson and "Start the questions"; opening it sets
  teach_seen_at (to measure later whether learning first helps). EN + HI (NCERT lines stay English, as in the book).
- Checked on the founder's real data (Molecular Basis of Inheritance): lac operon repressor / i gene, RNA polymerase II
  → hnRNA, chromatin packaging — each behind one of his wrong answers.
- Next: compare accuracy on taught lines between students who opened Learn first and those who skipped (teach_seen_at).

## 2026-11-06 — Logo on public pages no longer flashes the sign-in page

- Founder: on /forecast-record (and other public pages) the logo went to the "Sign in" welcome page and then jumped to
  Today, which looked like a logout. Cause: `/` rendered for visitors first and redirected signed-in students only after
  its Suspense part checked the session. Fix in `src/proxy.ts`: a request for `/` with a session is redirected to
  `/today` before rendering (refreshed cookies copied onto the redirect); /today still sends unfinished setups to
  /onboarding. Nobody was ever signed out.

## 2026-11-06 — Outreach: the agents reach the student at the right moment

- Founder: the part that decides whether the app is fully automated. Pure agent `src/lib/agents/outreach.ts` (11 tests),
  limits `src/config/outreach.ts`, server `src/lib/agent/outreachServer.ts`, migrations 0043 (push_subscriptions, nudges)
  and 0044 (pg_cron `outreach-hourly` at :05 → POST /api/agent/nudge with the Bearer from Supabase Vault "nudge_secret";
  same value NUDGE_SECRET in Vercel). Applied and locked.
- **Decides per student, every hour**, one message at most: a coordinator change waiting (≥1 h) → the mission not
  started an hour after the student's usual study hour (median start hour of their last 15 tests, default 17:00) →
  evening (20:00+) streak of 2+ at risk → a checkpoint ≤5 days away with the prediction >10 behind (every 3 days) →
  comeback after 3+ inactive days (every 3 days, weekly after 14). Never: 22:00–07:00 IST, more than 2 a day, the same
  kind twice a day; after 3 unopened in a row at most one every 2 days. Off with the student's reminder switch
  (mission_reminders) and for anyone who may not be tracked (minors without consent).
- **Channels**: Web Push (VAPID keys in Vercel; service worker shows it and records the open) to every browser the
  student turned on; else email for coordinator / checkpoint / comeback only (with the stop link). Android app:
  `@capacitor/local-notifications` — Today fetches /api/nudge/schedule (next 2 days: mission at the usual hour,
  evening streak, tomorrow's mission) and replaces them on every open, so a finished mission cancels them; no Firebase.
  Needs a new APK (mobile/** changed: plugin, POST_NOTIFICATIONS permission via scripts/add_deeplink.py).
- **One tap**: each message opens the exact place (/today#mission, /today#coordinator, /plan/goal) with ?n=<id>; the
  open is recorded (nudges.opened_at), which drives the back-off and lets us measure which messages help.
- Today: "Get reminders at your study time" card (Turn on / Not now for 7 days), then "Reminders are on · Turn off".
- No message text is stored, only kind + numbers. Push contact is the app URL, not a personal email.

## 2026-11-06 — Agent council: disagreements in the open, the goal keeps its work

- Founder: agents should flag disagreements, listen to all, adjust and still reach the target. New `src/lib/agents/council.ts`
  (pure, 11 tests) runs in the 06:00 mission job (missions.ts) after the Study Agent and the coordinator:
  - Sides: Goal Agent (size for the goal pace, mock when due), wellbeing agent (rest after a long streak, steady work after
    falling scores, easy return), Study Agent (short after missed days), coordinator (light day, accepted pause/extra mock).
    The wellbeing agent now changes the mission (before, it only showed a card).
  - Rules in order: the student's decision wins (pause: no make-up, the Goal Agent re-plans; extra mock stays) → health
    caps today (rest 12, falling scores 20) → the goal keeps its work: every question cut becomes make-up, repaid +5/day
    on good days after a done day, max 30/day, capped 60, expires after 14 days; a due mock moves at most 2 days for rest,
    never dropped.
  - Memory per student in agent_events council/day (make-up, mock delays, who disagreed, the decision).
  - The mission card shows "Your agents talked it over" (who wanted what, what won, how it is made up); EN + HI.
  - Week test: 2 rest days + good days → the week's total equals 7 × the goal size, make-up 0.
- Focus is not a conflict: plan, coordinator focus, root cause and misconceptions are merged by priority (Study Agent).

## 2026-11-06 — Proof: does the coordinator help? (fair test, public record)

- Founder: prove the coordinator's changes raise scores, in a way that builds trust. Protocol written first, before any
  data: `docs/COORDINATOR_EVIDENCE.md` (measures, thresholds, verdicts fixed; changes only as new dated sections).
- **Random holdout**: for `mock_below_plan` and `checkpoint_missed`, 20% of events (hash of student, event, day —
  `trialArm`) get no extra change; the normal plan continues. Never held out: student requests, missed days, burnout.
  Every event logs a trial (agent_events coordinator/trial: arm, day, the plan's weak chapters, the mock) for both arms;
  a held-out event counts as handled so it cannot fire again a day later and get treated.
- **Analysis** `scripts/ml/coordinator_impact.py` (weekly in the pipeline; 6 tests in test_coordinator_impact.py):
  primary = accuracy on the event's weak chapters, 14 days after vs 28 before (≥5 answers each); also next mock vs the
  triggering mock (28 days) and missions done in 7 days. Effect act − holdout, 90% bootstrap resampling students.
  Verdict: collecting (<30 per arm) / helps / hurts / no clear difference; missing outcomes counted per arm.
- **Safety**: primary "hurts" → experiment_state coordinator_<event> = off → the coordinator stops that change for all.
- **Public page** `/coordinator-record` (in sitemap; linked from the coordinator card and the forecast record): counts,
  every measure with both groups, the difference and range, verdict, missing counts, the never-held-out events as plain
  averages labelled "cannot show cause". Checked on a phone with sample results, then the real empty record restored.
- Next: nothing to decide until ~30 trials per arm complete their 14-day window.

## 2026-11-06 — AI coordinator (the agent above the agents)

- Founder: build the AI coordinator first, perfectly. Pure logic `src/lib/agents/coordinator.ts` (10 tests), limits in
  `src/config/coordinator.ts`, server `src/lib/agent/coordinatorServer.ts`, migration 0042 (applied, locked):
  `plan_adjustments` (light_days, focus_chapters, extra_mock, pause, change_target; pending/active/declined/undone/done)
  and `coordinator_messages` (event, AI text or message key + vars, student text). Students read own rows (RLS);
  writes only via the server.
- **Events** (`detectEvents`, from the other agents' outputs): full mock ≥30 below the plan line or ≥40 below the last
  mock; ≥40 above the line; ≥2 missed days; a checkpoint missed in the last 3 days; burnout warning while the goal is
  stretch/behind; a student message. No repeat of an event within 4 days.
- **Decisions**: the model (agent loop, tools get_situation / get_last_test / find_chapters / propose_change) may only
  propose changes that `checkAdjustment` accepts (light days ≤3 at 10 questions; focus ≤3 real chapter ids ≤7 days;
  pause ≤7 days; extra mock within 7 days; target 200–720). Light days and focus start at once (Undo); pause, extra mock
  and a new target wait for Accept. Without a model, `rulesResponse` makes the same bounded changes.
- **When it runs**: after every submitted test (`after()` in tests/data.ts, model, max 1 proactive run/day); in the 06:00
  mission job before the mission (rules: missed days, checkpoint, burnout); when the student writes (model, daily AI
  agent limit).
- **Effect**: the mission job applies active changes — focus chapters lead (as the plan's fix list), a pause blocks mocks
  and shortens missions, light days shorten, an accepted extra mock day becomes a mock; "Why this mission" names the
  coordinator. Accepting a new target writes target_score.
- **Today**: "Your coordinator" card after the mission: latest message, changes waiting (Accept / Not now), active
  changes (Undo), and "Tell your coordinator" (e.g. school exams 10–15 Nov).
- Live test (founder, 16:15): "I have school exams from 10 to 15 November" → the model proposed pause 6 days,
  10–15 Nov, why school_exams, pending (row checked in the database). Fixed after: the reason it wrote was the code word
  "school_exams" — `checkAdjustment` now refuses a reason that is not a sentence (the model reads the error and retries),
  the card hides such reasons, and "You said" strips the student's own quotes.
- Unsure / next: daily job now ~10 more queries per student (fine for today's numbers; batch if >300 active students).
  The coordinator's own outcomes (did the change help?) are logged in agent_events (coordinator / student_accept …) for
  the next step: measuring whether its changes raise scores.

## 2026-11-06 — Same plan behaviour for every student

- Checked every case (Class 11 / 12 / dropper × own target / no target / no goal data × with / without answers): 18
  scenario tests on `buildPlan` (blueprint.test.ts): phases end with the last days, blocks end on the exam, the course's
  current chapters always feed the mission while learning, a scored plan only with a target and answers.
- Fixed two gaps: (1) no stage chosen → the mission skipped the plan and the page had no course; both now plan as
  Class 12 (the page shows the track with a Change link). (2) no target → the page planned for the suggested target but
  the mission used none, so the weak chapters could differ; `planFocusFor` now uses the same suggested target.

## 2026-11-06 — The plan drives the daily mission; clearer plan page

- Founder (screenshots): unclear how the plan is taught (open each chapter? automated?), labels "Fix first / Not tested
  yet / Learn + fix" unclear, chapters repeated across blocks.
- **Automated now**: `buildPlan()` (blueprint.ts) is the one builder for the page and the 06:00 mission job
  (`planFocusFor` in agent/goal.ts, course via new `courseFor(db, …)`). Its current block — the course's chapter in each
  subject + this block's weak chapters — is passed to the Study Agent (`AgentState.plan`); their concepts get ×2 (fix)
  / ×1.5 (course) priority, and the mission's "why" says "Your plan: … is in this month's weak chapters" or "… the chapter
  your course is on now". Works with or without a target. Test in teacher.test.ts.
- **Page**: "How this plan runs every day" box (agent builds the mission at 6:00; Start on Today; Read a new chapter first;
  answers move chapters off the fix list; mocks come by themselves) + "Right now your agent works on: …" + button.
  Labels: Weak: fix (<60%) / Getting there / Target reached / Not tested yet (<3 answers), with a legend; block tag
  "New + weak chapters".
- **Bug fixed**: a course chapter spanning two blocks was listed in both; now only in the block where it starts (or today).
- Before this, missions ignored the course calendar entirely (only forecast × weakness × subject weight).

## 2026-11-06 — Full plan for every student: no target, Class 11, Class 12, dropper

- `/plan/goal` now works for everyone (linked from every state of the Today goal card):
  - **No target**: `suggestTarget()` (goalAgent.ts) = what the student's own answers make reachable at 15 marks/week,
    rounded down to 10; the plan is built for it and says so, with "Make {t} my target" (one tap) or choose another.
    Only the plan page suggests; the daily missions still use the student's own target only.
  - **No prediction yet / no tracking consent**: a syllabus-and-dates plan (monthly blocks from the course calendar, no
    scores) with the short per-subject test to add score targets.
  - **Your year at a glance** by stage (`stagePhases`, config `BOARD_EXAMS` 15 Feb–4 Apr tentative, `SCHOOL_YEAR_END`,
    `LAST_DAYS` 7, `DROPPER_REBUILD_SHARE` 0.3): Class 11 = Class 11 with school → Class 12 + weekly Class 11 revision →
    boards → sprint → last days; Class 12 = finish Class 12 + revise Class 11 → boards (no mocks, one short mission a day)
    → sprint; Dropper = rebuild weakest high-weight chapters (≥30 days) → full syllabus test-led → revision rounds → last
    days. Each phase: dates, 3 concrete actions with the student's hours, mock gap from the track.
  - Track line (stage, NEET year and approximate date, hours/day) with a link to change it.
- Fixed exam timing text: NEET is 3 hours (config durationMin 180), 2–5 pm.
- 9 new tests (phases per stage, phase cut at today, target-less blueprint, suggestTarget).
- Unsure: board exam window is the usual CBSE window, not this year's announced dates; state boards differ.

## 2026-11-06 — Full plan to the target score (/plan/goal)

- Founder: the plan to 700 must be comprehensive, realistic and authentic, better than coaching. New Goal blueprint agent
  (`src/lib/agents/blueprint.ts`, pure, 8 tests) and page `/plan/goal` (button "Open your full plan" on the Today goal card):
  1. Honest header: predicted now, target, reachable at a strong pace (15 marks/week), the target's AIR in NTA's NEET 2026
     distribution (`rankForScore`), and a plain statement whether the target is a stretch.
  2. What the target means on exam day: target split over subjects by room to grow (`splitTarget`, adds up exactly), right
     answers needed with all attempted (4c − (n − c) = score, `correctFor`: 700 → 176 of 180), accuracy now → needed, and
     the "no wrong answers" figure (⌈score/4⌉) so skipping beats guessing.
  3. Month by month: blocks between the dated checkpoints (roadmap): new chapters from the course calendar (course.ts), weak
     chapters already studied to fix (most marks first, 4 per block), questions and mocks per block, score to reach;
     blocks after the track's revision start are numbered revision rounds, the last is the final stretch.
  4. Every day: reading/practice minutes (course), mission size and mock gap (Goal Agent), mistakes first, sleep.
  5. Chapter targets per subject: expected questions in the paper, the student's accuracy, status (strong/almost/fix/new)
     against the subject's needed accuracy, marks to win, Read link.
  6. How the plan is made (sources; a plan, not a promise).
- Predictor now returns every chapter (`chapters`: expected questions, shrunk accuracy, answers) — a cached payload without it
  is recomputed once. Roadmap's revision date now uses the student's track (class 12: 75 days, dropper: 60).
- Next: a weekly hours check (chapters left vs hours available) once study-hours data is reliable.

## 2026-11-06 — Goal card shows the plan to the target

- Founder: "where is the plan made for me to achieve 700?" The goal card only said the goal was steep. New `roadmap()` (goalAgent.ts, pure, 3 tests) shown under the goal on Today as "Your plan to {target}":
  where the next marks come from (per subject and the 5 chapters worth most, from the predictor's gains, each with a Read link), about-monthly score checkpoints on a straight path from today's prediction to the target (last one = exam day), and the daily routine (mission size, mock gap, date revision-only starts).
- Same day, founder: "the planner should update every day according to performance". The roadmap now uses each morning's
  prediction logged by the daily mission job (agent_events goal/plan, 06:00 IST cron) as the score history: the plan starts
  on the first day with the current target (a new target = new plan); checkpoint dates stay fixed; passed checkpoints are
  marked met/missed against the start line with the score the student had; the ones ahead are re-drawn daily from today's
  prediction; a "Today's update" line shows the change since the last day and ahead/behind the plan. 5 roadmap tests.
- Unsure: the prediction only refreshes when the student opens Today, so a student who skips the app has the same score
  logged each morning (correct: no new answers).

## 2026-11-06 — NCERT reader: tables as images, unnumbered maths, figure labels, Hindi chapter link

- **Tables** (`scripts/ncert/figures.py`): every "Table N.N" caption in the 79 PDFs is cut out as an image (pdf `find_tables` under the caption, else a bounded fallback that is rejected when it contains running paragraphs). Shown in place like figures (`t5.1` keys in `ncert_figures.json`, `public/ncert-fig/`). `--tables-only` re-cuts only tables.
- **Unnumbered maths** (`scripts/ncert/equations.py --unnumbered`): Physics/Chemistry display lines that are formulas (≤1 real word, narrow, contains maths) are cropped as `u…` images and placed by matching their squeezed text (≥10 chars, has "="); unmatched ones are simply not shown. 554 numbered + 478 unnumbered.
- **Leftover figure labels** (`notes.ts removeFigureLabels`): a figure's own labels (harvested from inside its crop) are removed only from the line that holds that figure's caption.
- **Hindi** (`ncertHindi.ts`): chapter page links to the official Hindi NCERT PDF (`khbo1…`, `lhph2…` etc.), highlighted for Hindi users. Pattern not verified live (ncert.nic.in is blocked from the build machine) — founder to tap once.
- Next: check a few chapters on the phone; if a table/equation crop looks wrong, note chapter + key and drop it from the JSON.

## 2026-11-03 — Photo doubts: step-by-step working and circuits solved by code; student checks the reading

- Goal (founder): the app should solve photographed questions, not refuse them. Three causes of "could not verify" fixed:
  1. **Multi-step working** (`agents/calcSteps.ts`, variables in `safeMath`): the model writes named steps (`Rp = 6*3/(6+3)`, `R = Rp + 2`, `I = 12/R`); code evaluates each in order and shows every value. No more single-expression limit.
  2. **Circuits solved by code** (`agents/circuit.ts`): for DC circuits the model only lists parts (R, V with + and − terminals, W wires) between named points; code solves by modified nodal analysis (series/parallel, Wheatstone and unbalanced bridges, several cells, internal resistance, equivalent resistance). 6 unit tests incl. balanced and unbalanced bridges.
  3. **Student checks the reading**: the photo is read first and shown in editable boxes (question, options); the student fixes any misread value, then taps Solve. A signed ticket (`lib/photoTicket.ts`, HMAC with PHOTO_TICKET_SECRET or the service key) allows 3 solves per photo within 20 minutes without another doubt; after that a solve uses a doubt.
- Checks in code on every answer: each step must calculate; every number must come from the question/figure (also allowed: constants, powers of ten, 1–4, squares/cubes, and ×/÷ 2, 3, 4 of a given number); for number options the answer must match one, else one retry with the code's exact finding.
- Live on Gemini Flash-Lite (drawn test photos): unbalanced bridge (2, 4, 3, 5, 6 Ω, 10 V) read with all connections and solved by nodal analysis, 2.92 A = option A, ~4 s; projectile from a tower solved 5 s after one retry (first try had a sign error, caught by code).
- Not yet: real book photos at scale; non-DC circuits (capacitor networks, AC) still go through the step form.

## 2026-11-03 — Testing accounts without the daily AI limit

- New env `AI_UNLIMITED_EMAILS` (comma-separated emails, set in Vercel and `.env.local`). Those accounts skip the daily AI counts (doubts, explanations, coach, photos, Socratic) and get the Pro features. Other students are unaffected. The monthly token budget (`LLM_MONTHLY_TOKEN_BUDGET`) still applies. The email is looked up once per server instance and cached.
- Reset today's counters for the founder's account on 2026-11-03 (ai_usage) to continue testing.
- Next: set `AI_UNLIMITED_EMAILS` in Vercel and redeploy the top deployment.

## 2026-11-03 — Photo: long figure descriptions no longer cut off

- Founder's bridge-circuit photo: the figure description stopped mid-sentence ("…connecting to the same vertical"), so the solver got half a circuit and the answer was refused. The question text was cut at 700 characters and the reading call had 700 output tokens, which Gemini's thinking also uses. Now 2,000 characters, 3,000 tokens for reading, 4,000 for solving.
- Why a photo got no answer is logged on the server (`photo doubt unverified <reason>`: no_json, no_value, bad_expression, mismatch, unknown_numbers, no_steps), with no question text or student data, to check in Vercel logs.
- Unsure: bridge circuits need node analysis; a small model may still fail them (refused, never guessed).

## 2026-11-03 — AI calls have time limits; a busy model is skipped for 5 minutes

- Founder: photo doubt "taking too much time, no response". Gemini 3.8 Flash (free tier) can hold a request 20–40 s before a 503; then the fallback ran 2–3 more calls and the request outlived the page.
- Every AI call now has a time limit (25 s, `timedFetch`; a timeout counts as busy). The photo model gets 15 s; after one busy answer it is skipped for 5 minutes (per server instance) and calls go straight to the main model. `/ask` and `/today` allow 60 s (`maxDuration`).

## 2026-11-03 — Busy AI model: fall back instead of "something went wrong"

- Founder set `LLM_PHOTO_MODEL=gemini-3.8-flash`; Google answered every call with 503 "high demand" (free tier), so photos failed with "something went wrong". Now `withFallback` sends the same call to the main model when the photo model is busy (429/5xx), and any AI helper that still hits a busy model shows the "busy, try again" message (`isOverloaded`), not an error.

## 2026-11-03 — Photo circuits: read the connections, one retry for worked-out numbers

- Founder's phone test: the circuit photo was refused ("could not verify") after the numbers check. Causes: the reader listed resistor values but not how they connect, and Flash-Lite wrote worked-out values (7.5 = 6 + 1.5) that are not printed in the question.
- Reader prompt now asks for the connections (series/parallel, branches) and says unreadable if any is missing. When the only problem is numbers not in the question, the solver is asked once to rewrite the expression from the given numbers (`unknownNumbers`); a second failure stays "could not verify". Live on Flash-Lite: a drawn 6 Ω ∥ 3 Ω + 2 Ω, 12 V circuit was read with its connections and solved, twice.
- Optional `LLM_PHOTO_MODEL`: a stronger model for photos only (e.g. gemini-3.8-flash when it is not overloaded); default LLM_MODEL.
- Unsure: real circuits from books (crowded, slanted photos) are harder than the test drawing; a photo may now cost 3 calls (read, solve, retry).

## 2026-11-03 — Coach builds the topic the student names; photo answers must use the photo's numbers

- Found by the founder on a real phone: "I have 1 hour and I am weak in optics" built a Molecular Basis of Inheritance test, because the coach could only build from the weak-topics list and optics was not on it. New tool `find_chapters` (matches the student's words against the chapter catalogue, `matchChapters` in `studyTools.ts`); the coach must use it when a topic is named and must not swap topics. Live check on Gemini Flash-Lite: find_chapters → Ray Optics + Wave Optics, 15 questions. The coach no longer shows ids or claims to start the test; its reply has its own disclaimer (not the NCERT one).
- Also seen on the phone: a circuit photo was "solved" from "the standard diagram typically associated with this question". Now the reader must describe the figure with every value (or say unreadable), and `numbersFromQuestion` refuses a solution whose expression uses a number not in the question/figure (constants, powers of ten, 1–4, and squares/cubes of given numbers allowed). Such answers show "could not verify".
- Unsure: the constant list may refuse some valid solutions that use an unusual constant; widen it from real cases.

## 2026-11-03 — Gemini checked against the real API

- Fix: Gemini 3 models need the "thought signature" of each tool call sent back; it is now kept on `ToolCall.signature` and returned. Thought parts are left out of the answer text.
- Live test with the founder's free key, `gemini-3.5-flash-lite`: plain answer correct; coach loop called get_weak_topics then build_practice_test (Ray Optics, 15) and answered; photo flow read a test image, solved KE = 9 J, code checked it and picked option B.
- `gemini-3.8-flash` returned 503 "high demand" on the free tier at test time; `gemini-2.5-flash` is closed to new users. Use `LLM_MODEL=gemini-3.5-flash-lite` for now.
- Node in the dev container needs `NODE_USE_ENV_PROXY=1` to reach Google; Vercel does not.

## 2026-11-03 — Gemini as a second AI provider

- `src/lib/llm.ts`: `GeminiProvider` (text, pictures, function calling). Switch with `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `LLM_MODEL` (a Flash model; `LLM_FAST_MODEL` optional). `llmConfigured()` now checks the key of the chosen provider; the weekly job and digest use it too. Tests mock the network (`llmGemini.test.ts`); not yet tried against the real Gemini API.
- Free Gemini tier: for the founder's own testing only. Google may use free-tier prompts to improve its products and reviewers may read them, which does not fit the privacy notice for students (many under 18). Use a paid key before students use it.
- Next: set the key in `.env.local` or Vercel and try a doubt, a photo and the coach; then `npm run bench` to compare quality before relying on it for the question gate.
- Unsure: Gemini's handling of our tool schemas (enums on integers are dropped; zod still checks them).

## 2026-11-03 — Photo doubts check the question bank first

- A photographed question is matched against approved questions in the bank before any solver call (`lib/agents/questionMatch.ts`, `findBankCandidates` in `rag/server.ts`). It matches only when the numbers are the same, at least 72% of the words are shared, and the bank has an official key. The official answer is then shown, and no solver call is made. Otherwise the existing solver path runs.
- Only approved questions are searched; drafts never show. No migration.
- Next: check the match rate on real past-paper photos; the search currently looks at the longest word only, so loosen it if matches are missed.
- Unsure: a photo of a question with a different wording but the same numbers can still miss; that's the safe side.

## 2026-11-03 — App icon now uses the real logo mark

- The app icon was a simplified infinity loop: it lacked the mint "mind" nodes and had the centre dot in the middle. Now every icon is drawn from the same geometry as `src/app/Logo.tsx`: `public/icons/*` (PWA, maskable), `src/app/apple-icon.png`, `src/app/icon.svg`, and the Android sources `mobile/assets/icon-only.png`, `icon-foreground.png`, `icon-background.png`.
- One script makes them all: `node scripts/icons/make_icons.mjs` (uses `sharp`). Change the mark in `Logo.tsx` and in that script together.
- Next: the Android app shows the new icon only after a new APK is built and installed (android.yml). The web icon updates after the next deploy; phones that already added the app to the home screen keep the old icon until re-added.
- Unsure: how the maskable and adaptive icons look on a real phone's shape mask; check on the phone.

## 2026-11-03 — Misconception hints, Socratic tutor, photo doubts, study coach on Today, saved lessons

All AI parts need `ANTHROPIC_API_KEY` + `LLM_MODEL` in Vercel (suggested: main = Sonnet 5.5, `LLM_CHECK_MODEL`/`LLM_FAST_MODEL` cheaper). Until then they show "AI help is off". Tested with stub models only, never with a real model.
- **Misconception hints** (`lib/misconception.ts`, rules only, no AI): on a wrong answer the report names the likely slip when the two options are numbers (flipped sign, power of ten/unit, factor 2, inverse, π, square) or the question wording is a trap (NOT, combination). Worded as "likely".
- **Socratic tutor** (`agents/socratic.ts`, `ask/SocraticBox.tsx`): one guiding question per turn from NCERT passages, max 6 student turns, ends with [DONE] only if a valid citation is present. Each student message uses one doubt of the day's allowance (no migration).
- **Photo doubts** (`agents/photoDoubt.ts`, `ask/PhotoBox.tsx`, image input in `llm.ts`): the model only reads the photo. Theory questions go to the NCERT-grounded tutor. Numerical ones: the model gives steps plus one expression; code evaluates it (safeMath), shows the answer only if it agrees, and picks the matching option. Photo shrunk in the browser, used in memory, never stored. One photo = one doubt. Numerical steps are not NCERT-cited (labelled as AI steps).
- **Study coach on Today** (`ask/CoachBox.tsx`, `askCoach`): the tool-using agent loop, uses the "agent" allowance (Free 0, Plus 3, Pro 10). It can build a test; the student taps Start. `budgetedLLM` now also covers tool calls.
- **Offline**: "Save for offline" on the NCERT reader keeps that lesson on the phone only when the student taps it (service worker `save-lesson`); listed on the offline page; wiped on sign-out. Privacy text updated (saved lessons, photos) — needs the lawyer's read, version not bumped.
- Still not possible offline: starting a NEW test (the server must pick and create it). A test already open works offline.
- Next: add the AI key, try each on real questions, run `npm run bench`. Unsure: Socratic quality and photo reading on real handwriting/low light are untested.

## 2026-11-03 — Amber offline bar in the Android app

- Opening the app with no internet showed the WebView's own error page, because the app loads the website and our bar lives in the website. New local page `mobile/www/offline.html` (same amber bar EN/HI, Try again button, opens the app by itself when the phone is online) and `server.errorPath` in `mobile/capacitor.config.json`. The web bar now pads for the status bar (`env(safe-area-inset-top)`).
- Needs a new APK (android.yml builds it on push to `mobile/**`); the old installed app will not change. Next: install the new APK, switch on airplane mode, open the app.
- Unsure: not tested on a real phone. A page already open when the internet drops uses the website's own bar (already working in the browser).

## 2026-11-03 — PwD option on the Colleges page

- New checkbox "I have a disability (PwD)" (EN/HI). Ticked: the student's category PwD seats are added to the ordinary category seats; for one college and quota the row with the higher closing rank is shown. Other categories' PwD seats are never mixed in. `reachableColleges(..., pwd)` in `lib/admissions/reachable.ts`; 3 new tests.
- Unsure: the PDFs list one rank per candidate and I could not confirm whether it is the all-India rank or the PwD rank for PwD candidates, so the page tells the student to check against MCC. "General PwD" seats exist only from Round 2 on.

## 2026-11-03 — A test keeps working when the internet drops

- Tested before this: on the live site, with all network blocked, a page request shows /offline (EN/HI) and the amber bar appears on an open page.
- Player (`attempts/[attemptId]/Player.tsx`, helpers in `lib/offlineAttempt.ts`): answers not yet uploaded, the submit request and the clock offset are also kept in the device's localStorage; a reload or closed tab restores them. Offline label "saved on this phone". If Submit (or time-up) happens offline, the test is NOT submitted until waiting answers are uploaded; a notice says so, and it submits by itself when the connection returns (also after a reload). Marking is still only on the server (`marker.ts`); nothing is marked on the phone.
- Service worker v2: also keeps the open test page `/attempts/<id>` (replaced on every online load, deleted when the test is submitted or on sign-out, never for the report) so a reload with no internet still opens the test. The offline page shows "Continue your test" when one is stored.
- Clean-up: report page removes the stored copy; sign-out goes to `/?signedout=1` which wipes all; entries older than 7 days are pruned.
- Privacy page: new "On your device" section (EN/HI). Version number NOT bumped; the lawyer review should cover it.
- Tests: 6 new (storage helpers) + 3 new (service worker keeps/forgets the test page). Not run end to end with a real student account (no keys here).
- Checked by the founder on a real phone (2026-11-03): airplane mode, two answers, reload, internet back, submit: works.
- Known limits: a test must have been opened online once on that device; starting a NEW test, lessons and the NCERT reader still need internet; the server accepts late uploads until the test is marked (unchanged rule), so answers given offline before the deadline still count when uploaded in time for the server's own cut-off (ANSWER_GRACE_SEC).

## 2026-11-03 — Google sign-in published, sitemap submitted

- Search Console: property `https://www.infinitmindai.co.in/` (the site redirects to www) verified with the HTML file `public/google67a62d0f53c58728.html` (do not delete it). `sitemap.xml` submitted: status Success, 90 pages found.
- Google Cloud project "InfiniteMind AI": Branding filled in (home page, /privacy, /terms, authorized domains `infinitmindai.co.in` and the Supabase domain; no logo, since a logo forces verification) and the OAuth app moved from Testing to In production. No sensitive scopes, so no Google verification is needed.
- Unsure: the Search Console property is owned by the Google account signed in to the app's browser. Add other owners there if needed.

## 2026-11-03 — MCC results update themselves

- `.github/workflows/mcc-update.yml` runs three times a day (and by hand): `scripts/automation/fetch_mcc.py` reads the MCC "current events UG" page, picks FINAL allotment PDFs for Round 2, Round 3 and the stray vacancy round, skips any whose bytes are already recorded in `data/processed/mcc_sources.json` (seeded with the three PDFs the founder uploaded), parses, merges, runs the data tests, and the workflow pushes the new `mcc_*.json`. Any failure stops the run before anything is written; GitHub emails the failure.
- A final result for a numbered round with no layout (Round 4 and later) fails on purpose instead of guessing columns.
- Tests: `scripts/automation/test_fetch_mcc.py` (link finding and round detection; 4 tests).
- Verified on GitHub (manual run, 2026-11-03): the first run got HTTP 403 for the default Python User-Agent; with browser-like headers it found Rounds 2, 3 and the stray round, and all three files were byte-identical to the founder's uploads ("unchanged", nothing to update). The PDFs live on cdnbbsr.s3waas.gov.in, linked from mcc.nic.in/current-events-ug/.
- Unsure: if MCC re-uploads a corrected PDF the hash changes and it is re-read (intended). Later rounds may need column positions re-measured (the run then fails on the checks).

## 2026-11-03 — Fewer duplicate colleges in the closing ranks

- Colleges missing from Round 1 were cut at different places in each PDF (e.g. "Karpaga Vinayaga ... Tamil Nadu" and "... Tamil Nadu,GST ROAD"), so one college appeared 2–3 times. `merge_mcc_rounds.py` now joins them to the shortest later-round name they start with, strips quota text that spilled into a Datta Meghe name, and has one hand-checked alias (Srinivasan Medical College, Tiruchirapalli).
- Institutes not in Round 1 went from 47 name variants to 19 names; rows 4,084 -> 4,000, institutes 709 -> 681.
- Unsure: "Amrita School of Medicine" (no city in the later PDFs) fits two Round 1 colleges, so it stays as its own entry. The remaining 19 are colleges Round 1 did not have; two "Non-Resident Indian Bharati Vidyapeeth" entries are different colleges (dental, medical).

## 2026-11-03 — Stray vacancy round added to the college closing ranks

- Source: official MCC stray vacancy round PDF (137 pages, attached by the founder). Same table layout as Round 1, so `scripts/extract/mcc_stray.py` reuses the Round 1 parser: 3,108 allotments, serial numbers 1–3,108 all read, each with an institute and category (the run stops otherwise). `mcc_closing.py` now reads "GNYes" as General PwD (25 rows here; none in Round 1, so that file is unchanged).
- `merge_mcc_rounds.py` now also merges `mcc_round4_new_2026.json`: 4,084 rows, 709 institutes, 2,739 closing ranks grew. The page says "rounds 1 to 3 and the stray vacancy round".
- Unsure: 46 institutes (was 28) keep their own spelling because no Round 1 name matched; a college may appear twice. Nursing seats have no quota text, as in Round 1.

## 2026-11-03 — Colleges page now uses MCC Rounds 1 to 3

- Sources: the official Round 2 and Round 3 "final seat allocation" PDFs (attached by the founder; dated 12-09-2026 and 30-09-2026). They are rotated pages with the earlier rounds side by side, so `scripts/extract/mcc_later_rounds.py` reads word positions, takes only the last round block and keeps rows marked "Fresh Allotted" or "Upgraded" (13,436 in Round 2, 9,856 in Round 3). Checks: the counts of Fresh/Upgraded/Retained equal a plain text count of the PDF, ranks rise strictly, and a row that does not read cleanly stops the run.
- `scripts/extract/merge_mcc_rounds.py` -> `data/processed/mcc_closing_2026.json`: closing rank = highest rank allotted in ANY round, 4,014 rows (3,662 in Round 1), 691 institutes; 2,642 closing ranks grew. Names are matched to Round 1 by prefix (28 institutes had no match and are kept under their own name; 1 was ambiguous and kept as written). Quotas map to Round 1 names.
- `src/lib/admissions/mccClosing.ts` replaces `mccRound1.ts`; /colleges text (EN/HI) now says Rounds 1 to 3.
- Tests: 3 new on the merged file.
- Unsure: (1) a seat's closing rank still includes candidates who later upgraded away, so it can read higher than the true final rank (said on the page). (2) A candidate with a disability glued to the category ("GNYes") is stored as "General PwD"; PwD is still not in the picker. (3) The 28 unmatched institutes may show a college twice under slightly different names. (4) Parser column positions were measured on these two PDFs; a later round needs them re-checked.
- Next: Round 4 / stray vacancy PDFs when published: add a `LAYOUT` entry and re-run both scripts.

## 2026-11-03 — Tentative label on the exam countdown

- Today hero shows "Tentative: NTA has not announced the date" (EN/HI) under the day count. Remove it once the date is announced and `examDate` uses it.
- Trap tags: ran the same insert as migration 0034 on the live database: 0 new rows, so all 6,014 questions are already tagged. `npm run db:tag-traps` is only needed after future imports.
- Not code: privacy-policy legal review and the burnout thresholds (still guesses) are open.

## 2026-11-03 — Weak-internet support (first step of offline mode)

- `public/sw.js` (served with no-cache headers): static files (`/_next/static`, icons, diagrams) are cached after first use; a page request goes to the network and shows `/offline` if there is no connection. Pages, API, sign-in and student data are never stored on the phone. Registered in production only (`src/app/OfflineSupport.tsx`), which also shows an amber bar while offline. `/sw.js` is skipped by the proxy.
- New public page `/offline` (English + Hindi).
- Tests: 4, running sw.js in a fake browser. Not tried on a real phone yet.
- NOT done: taking a test offline and queuing answers. That needs the questions stored on the device and a safe way to mark later (marking stays in `marker.ts` on the server), so it is a separate task. The bar text says answers are saved only when back online, which is true today.
- Unsure: after a deploy, phones fetch the new sw.js on the next visit; old static caches are deleted when the version string changes.

## 2026-11-03 — Model benchmark harness

- `src/lib/benchmark/benchmark.ts`: fixed questions go to any model through `llm.ts`; the letter is compared with the key by code (no model judges). Counts unparsed replies and failed calls as wrong, scores per subject, deterministic sample (same seed, same questions), `compare` of two models with a sign test so a small gap is not over-read.
- `npm run bench:export` writes `data/private/benchmark_items.jsonl` (approved pyq/exemplar, key known, four text options, no figure; never committed). `npm run bench` (env `BENCH_MODELS`, `BENCH_SIZE`, `BENCH_SEED`) writes `data/private/benchmark_report.json`. It calls the paid API; default size 50. Not part of `npm test`.
- Tests: 10, with stub models. Neither script has been run here (no keys).
- Unsure: the items are past papers a model may have seen in training, so the score is a relative comparison of models, not a forecast of NEET marks. Next: new held-out original questions for the benchmark.
- Next: offline mode (#89).

## 2026-11-03 — Agent tool layer and loop (not in the UI yet)

- `llm.ts`: tool-use types and `completeWithTools` on the Anthropic provider (still the only LLM entry point).
- `agents/agentLoop.ts`: bounded loop (6 steps, 20k tokens, 45 s, 8 tool calls); unknown tools and tool errors become results the model reads; trace holds tool names and timings only.
- `agents/safeMath.ts`: own calculator, no eval. `agents/studyTools.ts`: get_weak_topics, get_revision_due, get_exam_info, build_practice_test (only chapter ids a tool showed in that run, allowed sizes, existing daily build limit), check_arithmetic.
- `lib/agenticCoachServer.ts`: `runStudyCoach`, returns null when no model is configured. Not linked from any page.
- Tests: 20 new, all with a scripted stub model; no real model has run this loop yet.
- Next: try it with a real key on a few tasks, then the benchmark (#88).

## 2026-11-03 — Read-only admin visit log

- New page /admin/log lists the latest 200 entries of admin_access_log: time (IST), admin email and page. Read-only. Its own visits are logged too.
- Linked from /admin/business.
- Checked: typecheck, lint, tests, build.
- Next: an option to export the log as CSV, if you want it outside Supabase.

## 2026-11-03 — Admin business dashboard logs visits

- /admin/business writes one row to admin_access_log per visit, the same as /admin/active. Logging never blocks the page.
- Checked: typecheck, lint, tests, build.
- Next: a read-only view of the visit log for the founder inside the admin area.

## 2026-11-03 — Trap tagging for new imports; operator access notice and admin visit log

- Trap tagger: scripts/db/tag_traps.mjs (npm run db:tag-traps) tags every question in the database with 'negative' and 'combination' using the same patterns as the app. The Physics/Chemistry loader runs it after each import. It only adds tags. The patterns in src/lib/questionTags.ts are exported as strings, and src/lib/questionTagsSync.test.ts fails if the script's copy drifts.
- Not run from here: the environment has no .env.local, so run `npm run db:tag-traps` once with the Supabase keys set, to tag the rows loaded since migration 0034.
- Privacy notice: new "Operator access" section (EN and HI) saying the team can see adult students' names, emails, stage and days active on the admin page, minors never shown, every visit recorded. LEGAL_VERSION set to 2026-11-03. Needs a lawyer's review like the rest of the notice.
- Migration 0036 admin_access_log (admin email, path, time; RLS on, no client access), applied to project kqwmjzcjmvsanguwwgef and locked.
- /admin/active writes one log row per visit. Logging never blocks the page.
- Checked: 219 tests, typecheck, lint, build, migrations.
- Next: log visits on /admin/business too; a read-only view of the log for the founder.

## 2026-11-03 — Rank estimate (range) from NTA's NEET 2026 score distribution

- src/config/neetRank.ts: official anchors (candidates scoring at least each mark) from NTA's 2026 re-exam result as reported by Careers360 and Medical Dialogues, cross-checked: 715→1, 700→19, 690→138, 650→1,492, 600→10,160, 500→90,780; qualifying table 213→9,96,935, 177→11,20,445. Update each year from NTA's press note.
- src/lib/rank/estimate.ts (pure, 5 tests): log-scale interpolation between anchors, rounded to 2 significant figures, always shown as a range; null below the lowest qualifying score.
- Today hero: "About AIR X to Y by NEET 2026 results" under the predicted score range. Full-paper reports (720 marks): rank card for score ± 10 marks with a link to colleges for the worse end of the range.
- Checked: 217 tests, typecheck, lint, build, migrations.
- Unsure: there are no official points between 500 and 213 marks, so ranks in that stretch are the least reliable (e.g. 450 → about 1.4 lakh). If NTA or a reliable source gives counts at 450/400/350, add them as anchors. The 2026 re-exam looks harder than earlier years (only 10,160 at 600+), so ranks for other years' papers will differ.
- Next: show the range on the weekly mock result next to the all-India rank among app students.

## 2026-11-03 — Mission uses the spaced schedule; burnout early warning

- Daily mission review now uses the same spaced schedule as the practice page (mistakeQueue). ReviewCandidate gets an optional dueOn: when set, it decides eligibility (due on or before today) and order (earliest due first). Candidates without dueOn keep the old rule, so existing tests are unchanged.
- src/lib/agents/wellbeing.ts (pure, 6 tests): one nudge at a time, first match wins: rest day after 14 active days in a row; come back gently after 5 usual active days then 3 days away; score dip when the last 3 tests average 10+ points below the earlier ones (needs 5 tests). Plain rules, no AI.
- src/lib/wellbeingServer.ts reads only the student's own 21 days of activity and scores. Today shows one calm card when a rule fires, with the Tele-MANAS 14416 line. EN and HI text.
- Checked: tests, typecheck, lint, build, migrations.
- Next: check the card on a real account with a short test history. The 21-day window means mistakes older than that drop out of the schedule.
- Unsure: thresholds (14 days, 10 points) are first guesses, not tuned on real students.

## 2026-11-03 — Practice made for you: spaced mistake revision, weakest chapters, time analysis

- src/lib/practiceInsights.ts (pure, tested): mistakeQueue() schedules every question the student has got wrong with the same memory model as the NCERT cards (wrong → back next day, right → further out, mastered → done); weakChapters() ranks chapters by accuracy (skipped counts as not known, at least 3 questions seen); timeAnalysis() gives time per subject, the 5 slowest questions, and wrong answers that took 90 s or more.
- src/lib/practiceServer.ts: reads the student's own last 200 submitted attempts (RLS). No migration: the schedule is rebuilt from attempt history each time.
- builder: createQuestionListTest() makes a test from a fixed list of approved questions (same daily build limit).
- Actions: startMistakeRevision() (up to 20 due mistakes) and startWeakPractice() (15 questions from the 3 weakest chapters). Both recompute the list on the server.
- UI: "Practice made for you" on Today (tracking students only); revision card at the top of the mistake notebook; "Where your time went" on every test report. EN and HI text.
- Checked: 206 tests, typecheck, lint, build, migrations.
- Next: the daily mission still picks review questions by "oldest mistake first"; it could use mistakeQueue() so both agree.
- Unsure: with 200 attempts of history the page reads more data for heavy users; fine for now, revisit if Today slows down.

## 2026-11-01 — Admin: active adult students with names and emails

- New page /admin/active lists students aged 18 or over who started a test or used AI in the last 7 days: name, email, stage, days active (of 7), last active day.
- Only profiles with is_minor = false are included. Students whose age status is not set (null) are also left out, so unknown status never shows.
- Linked from /admin/business. Admin-only (requireAdmin).
- Not yet built: a log of who opened the page. Ask before adding it, since it needs a migration.
- Checked: typecheck, lint.

## 2026-11-01 — Admin business page: detail under every section

- Added businessDetail() in src/lib/admin/business.ts: sign-ups per day (14 days), students by stage and language, tests and AI calls per day (7 days), latest 30 payment orders, latest 20 errors. No names, emails, student ids or answers. The error message text is not shown.
- The business page shows a table under each section.
- Checked: typecheck, lint, production build.
- Next: open /admin/business as the admin and check the tables against the counts at the top.

## 2026-11-01 — CI fix: lint error on the sign-in page

- CI failed on bbdd352: `react-hooks/set-state-in-effect` in src/app/login/GoogleSignIn.tsx. The platform check now uses useSyncExternalStore (null on the server and first paint, then web or app), so no effect calls setState.
- Checked: lint, typecheck, 200 tests.
- Next: confirm the CI run is green after push.

## 2026-11-01 — Profile study tools: cleaner tiles

- Colleges, calendar and notebook tiles now have an icon badge, the title, a one-line description from the small breakpoint up, and a filled "Open" pill. The New badge sits in the top-right corner.
- Checked: typecheck and build.
- Next: check on a phone (320 px and 390 px) and in dark mode.

## 2026-11-01 — App icon: larger mark on white, like other Android apps

- The navy tile made the mark small and dim on the launcher. The icon is now a white tile with a bold infinity mark that fills about 70% of the width (blue #3A5BFF left loop, teal #14B89A right loop, navy centre dot).
- Regenerated the same files as the previous icon change, plus src/app/icon.svg. Launcher background colour in mobile/package.json is now white.
- Next: check on a phone. If the mark is clipped by round launcher masks, reduce the foreground glyph scale in the regeneration script.

## 2026-11-01 — App icon redrawn as a full-colour tile

- The icon was a thin mark on white, which read faint on Android home screens. It is now a solid navy tile (#0E1440) with a thick infinity mark: blue-violet left loop, teal right loop, white centre dot. The mark sits inside the Android safe zone.
- Regenerated: public/icons (192, 512, maskable 512), src/app/apple-icon.png, src/app/icon.svg, mobile/assets (icon-only, icon-background, icon-foreground).
- mobile/package.json: the assets script uses the navy background colour instead of white.
- Not done here: the Android launcher icons are generated on the build machine (the android folder is not in the repo). Run `npx cap add android` if needed, then `npm run assets` in mobile/ and rebuild the APK, so the new icon reaches the phone.
- Next: check the icon on a real phone home screen (light and dark wallpapers).
- Unsure: splash.png still has the old logo; it is not regenerated here.

## 2026-11-01 — Polish: study agent input and button, profile tools in one row

- Study agent (Ask page and Today): input and "Plan it" sit on one row at every width; the button uses the primary style. The "Ask a doubt" link on Today uses the shared secondary button style.
- Profile: the three study tools (colleges, calendar, notebook) are one horizontal row on phones too. Phones show the title, the New badge and "Open"; the description shows from the small breakpoint up. Hover and press motion respect reduced-motion.
- Checked: typecheck, 200 tests, build.
- Next: check the new layout on a phone (320 px and 390 px widths) and in dark mode.
- Unsure: three tiles at 320 px may wrap the longest title to three lines.

## 2026-10-31 — Accountability: "Share your week" on Today; doubt-solving status checked
**Found**
- The AI tutor (doubts, explanations, study agent) returns "off" for every student while `ANTHROPIC_API_KEY` and
  `LLM_MODEL` are not set in Vercel. So doubts are not answered for students yet, including numericals.
**Done**
- Today shows "Share your week" (under the dashboard tiles): days completed this week out of 7, the streak, and the
  estimated score range, sent as a WhatsApp message the student chooses to send. The app sends nothing itself. Only
  counts and the score range are included. `src/app/(student)/today/ShareWeek.tsx`, Hindi and English.
**Next**
- Doubts: set the Anthropic key and model in Vercel (needs credit). Then numerical doubts: the AI works out the steps,
  and the final number is re-checked in code before it is shown.
- Parent weekly report by email, once the email sender is fixed.
**Unsure**
- The WhatsApp share text was checked in code only; the number format on phones is not yet seen.

## 2026-10-31 — Faster sign-in check on each page (proxy)
**Found**
- The Vercel trace of `/today` showed 228 ms spent in the middleware on every request. It called `getUser()`, which
  checks the session with the sign-in service each time.
**Done**
- `src/proxy.ts` now uses `getSession()`: it reads the session from the cookie and refreshes only when the token has
  expired. The redirect to sign-in still happens for signed-out visitors. Pages keep their secure check
  (`getUser()` in `src/lib/auth/dal.ts`), so private data is still verified on every request.
**Unsure**
- Not yet measured on the live site. Check the middleware time in the trace after the deploy.
- Signed-out visitors are still redirected correctly; tested in code and build only, not in a browser.

## 2026-10-31 — Score prediction reuses its last result (migration 0035)
**Done**
- Each student's score prediction is stored in `prediction_cache` and reused until they submit a new test or a day
  passes (`src/lib/agents/predictionFreshness.ts`, tested). Before, every Today or predict load re-read the last 60 days
  of test results for that student.
- Consent withdrawal (`erase_student_activity`, redefined from migration 0028 with one new delete) also erases the stored
  prediction. The table is server-only (no access for students or anon).
**Unsure**
- Not measured on the live site. The first load after a new test still recomputes.

## 2026-10-31 — Speed: shared catalogue cached; only each student's own data read live
**Found (code review; no live timings here)**
- Every Today and test-builder load re-read the whole shared catalogue: all approved review cards, all approved
  questions for the builder, the syllabus and forecast tables for the score prediction, and every NCERT line of the
  chapter being read. These are the same for every student, so they were read thousands of rows at a time, per request.
**Done**
- Cached the shared reads with Next's `use cache` (`cacheLife` "minutes" for cards, questions, syllabus and forecasts;
  "hours" for NCERT chapter text): `approvedCardRows` and `chapterText` (`src/lib/lines/server.ts`),
  `cachedApprovedQuestions` and `cachedChapters` (`src/lib/tests/builder.ts`), `predictionCatalogue`
  (`src/lib/agent/weeklyMock.ts`). Student data (mastery, attempts, tests, answers) is still read live, per student.
- Access stays as before: cached reads use the server's admin client and return only what the page already showed.
**Unsure**
- Speed was not measured here (no live database keys). Check after the deploy: Vercel function timings and Supabase
  query logs for `/today` and `/tests/new`.
- A withdrawn card or question can still show for up to about a minute after withdrawal.
**Next (if still slow)**
- The score prediction reads each student's last 60 days of test results (the full result JSON). Storing the prediction
  inputs per attempt would make it much lighter.

## 2026-10-31 — Sign-in logo centred; buttons and fields feel smoother
**Done**
- Stacked logo (sign-in page): mark and "InfiniteMind AI" name are centred on one axis.
- Shared buttons (primary, secondary, danger) and text fields in `src/app/ui.tsx`, so every page gets the same
  change: 44px minimum tap height, soft shadow, slight lift on hover, press feedback, a clear focus ring for keyboard
  users, and no motion when the phone asks for reduced motion.
**Unsure**
- Checked in code and the build only; not yet seen on a phone.

## 2026-10-31 — Today: study agent and "Ask a doubt" brought up and highlighted
**Done**
- The study agent ("Tell your study agent", with the example "I have 1 hour and I'm weak in optics") moved from the
  bottom of Today to just under the countdown and diagnostic card, in a highlighted card with a clear "Ask a doubt →"
  button. Still shown only to students who allowed tracking.
**Unsure**
- Not yet seen on a phone with a real account.

## 2026-10-31 — Profile: study tools and daily mission email brought forward
**Done**
- Profile now opens with "Your study tools": three highlighted tiles (Colleges for your rank, Exam calendar and
  wellbeing, Mistake notebook), each with a "New" badge, a one-line description and "Open →". The plain link cards
  lower down are gone.
- Daily mission email is its own card right below the tools, with an On/Off status badge, what it does, and the
  turn on/off button.
**Unsure**
- Not yet viewed on a phone with a real account (the build passes; the layout is by reading the code).

## 2026-10-31 — Trap tags for new generated questions; data check; round 2 status
**Done**
- New generated questions get their trap tags when they are saved (`src/lib/admin/generation.ts`, same rules as
  `src/lib/questionTags.ts`). Imported past papers still need the SQL backfill (migration 0034) run again or a tag step
  added to the PYQ loader: not done.
- Data check on the live database (read-only): usable approved questions per subject — Physics 1,702, Chemistry 1,698,
  Botany 1,264, Zoology 1,097 — enough for the 10-per-subject diagnostic. Tags stored: negative 494, combination 41.
**Not done**
- MCC Round 2 (final result dated 12.09.2026, `current-events-ug` on mcc.nic.in): the PDF has a different layout
  (2,666 pages, previous allotment and upgrade side by side). The round 1 parser does not read it and a wrong parse
  would give wrong closing ranks, so the Colleges page still shows Round 1 only. Needs a dedicated parser and checks.
**Unsure**
- The diagnostic, notebook, calendar and colleges pages have not been tried with a real student account: no
  database keys or sign-in here.

## 2026-10-31 — Colleges for your rank (official MCC Round 1, 2026)
**Done**
- Source: MCC "Final Allotment Result for Round 1 of UG Counselling 2026" PDF, linked from mcc.nic.in, 29,946 allotted
  candidates. Closing rank = the highest rank allotted in that round per college, course, quota and candidate category.
  `scripts/extract/mcc_closing.py` builds `data/processed/mcc_round1_2026.json` (3,662 rows, 662 colleges). The parser
  stops on any row it cannot read instead of skipping it.
- `/colleges` (linked from Profile): the student enters their NTA rank, category and course, and sees the colleges that
  rank reached in Round 1, tightest first, with the quota and closing rank. Lookup in `src/lib/admissions/reachable.ts`
  (tested); data read on the server only. No database change.
- No marks-to-rank: NTA publishes no official rank table, so the student enters their rank (per the founder's Option A).
**Next**
- Round 2 and later rounds when MCC publishes them: re-run the script and commit the new JSON.
- PwD categories are not in the picker yet (they are in the data).
**Unsure**
- Some quota names are split at the wrong space in the PDF (e.g. "Aligarh Muslim" / "Employees State"); the seat and
  closing rank are still right. "Non-Resident Indian" appears under two quota codes.
- Round 1 only: a rank that reached a college may not be allotted it after choices, vacancies or upgrades.

## 2026-10-31 — Trap tags on past questions; "Asked in NEET" in the NCERT reader
**Done**
- Migration 0034 `question_tags` (students read tags of approved questions only). Tags: `negative` (NOT / except /
  incorrect / false stems, 409 approved PYQs) and `combination` (correct/incorrect combination of statements, 30).
  The format is already `questions.style`. Rules are deterministic in `src/lib/questionTags.ts` (tested); the
  backfill in the migration uses the same patterns: change both together.
- Mistake notebook shows the trap tags on each wrong question ("NOT question: read for the negative").
- NCERT reader: every line NEET has asked shows a visible "Asked N×" badge, each section shows how many of its points
  were asked, and the legend explains it. Uses the existing `asked` count on `ncert_lines`.
**Next**
- Rank and college predictor waits for the official NTA and MCC files.
- Tags for new questions: run the tagger in the question pipeline (not yet wired).
**Unsure**
- Patterns are rule-based, so a few stems will be missed or over-tagged; checked on counts, not read one by one.
- The Haiku first pass was rule-based, not an LLM pass (no Anthropic credit in this workspace), so no LLM sample check.

## 2026-10-31 — Mistake notebook and exam calendar with wellbeing corner
**Done**
- Mistake notebook (`/notebook`, linked from Profile): every wrong answer in the student's submitted tests, newest first
  (last 100), with the question, their answer, the correct answer and a link to that test's report. Reads only the
  student's own attempts (RLS). `src/lib/notebook.ts`.
- Exam calendar (`/calendar`, linked from Profile): registration, admit card, exam and result months for the target
  NEET year with days left, computed from `examDate` in `src/config/tracks.ts`. Says clearly these are the usual
  months and to check nta.ac.in for the official dates.
- Wellbeing corner on the same page: sleep, breaks, a mock is not a verdict, and Tele-MANAS 14416 for help. General
  guidance only.
**Next**
- Not started: "Asked in NEET" highlights in the NCERT reader, tagging past questions by format and trap, Play Store
  release build (needs your Google Play account and signing key).
**Unsure**
- Exam months and the Tele-MANAS number are from general knowledge, not re-checked against NTA or the Tele-MANAS site.

## 2026-10-31 — OMR practice sheet and public chapter pages
**Done**
- OMR mode in the test player is now like the real exam: the question booklet in one scroll and a separate OMR answer
  sheet (bubbles per question, grouped by subject; sticky on the side on laptops, above the booklet on phones). Answers
  are filled on the sheet only; saving and marking are unchanged.
- Public pages for search engines, no sign-in: `/topics` (all chapters by subject with the count of past NEET/AIPMT
  questions) and `/topics/[chapterId]` (counts, years asked, "high-probability" wording, sign-up button), plus
  `sitemap.xml` and `robots.txt` (blocks api, admin, consent, auth). Only counts and chapter names are shown: no question
  text, answers or explanations (rules 4 and 6). Data cached for a day (`src/lib/publicTopics.ts`, `use cache`).
  A build without database settings renders these pages empty instead of failing.
**Next**
- Set `APP_URL` in Vercel (sitemap links) and add the site in Google Search Console, submit `/sitemap.xml`.
- Rank/college predictor still waits for official NTA/MCC data.
**Unsure**
- Not checked against live data (no database settings here). Counts include only approved past-paper questions.

## 2026-10-31 — Diagnostic test
**Done**
- New students see "Start with a 40-minute diagnostic" on Today until the score prediction is ready. It builds a
  personal 40-question test (10 per subject, 40 minutes, `DIAGNOSTIC_PATTERN` in `src/config/neetPattern.ts`) from
  approved questions with the same builder as other tests, then opens the normal player and report. Marking is the
  usual deterministic marker. No migration (stored as a `mock` test with pattern id `diagnostic-40`).
**Next**
- OMR practice, public SEO pages. Rank/college predictor waits for official NTA/MCC data.
**Unsure**
- Not tried against the live question bank; a subject with too few approved questions gives a shorter test (the
  builder refuses below half of the asked number).

## 2026-10-31 — Legal pages and business dashboard
**Done**
- Public pages `/terms`, `/refund`, `/contact` (text in `src/config/legal.ts`, prices and refund days read from
  `src/config/plans.ts`), linked from the home footer, the plans page and sign-up ("By creating an account you agree…").
  Contact page shows the grievance officer (`NEXT_PUBLIC_GRIEVANCE_EMAIL`, falls back to support email).
- `/admin/business` (admins only): students, trials, paid plans running, AI use, tests, payments, refunds, money
  received, errors in 24 h and the paths failing most. Counts only. Errors were already logged (migration 0024).
**Next**
- Rank and college predictor, public SEO pages, diagnostic test, OMR practice.
**Unsure**
- Legal text is a draft: a lawyer should read it before live payments. Razorpay also asks for the business address.

## 2026-10-31 — Today: first screen after sign-in made personal and motivating
**Done**
- Founder: the app should make a student feel "I can crack this" when it opens. Today now starts with a dark brand
  card: greeting by name and time of day, a big countdown ("183 days to NEET 2027", exam date from config), the
  predicted NEET score range (or how many questions until it is ready), and "your AI study partner has already planned
  today for you".
- Then "Your AI study partner": three one-tap tiles (Ask any doubt · Real NEET questions 1988–2026 · Read NCERT
  smartly), and "Where your next marks are": top 3 chapters with the most marks to gain (from the score predictor).
- Page title "Today" (was "Today's mission"). Components in `src/app/(student)/today/Hero.tsx`. Checked with a
  screenshot at phone width using sample data.
**Unsure**
- Real look depends on each student's data; new students see the countdown and "solve N more questions" line.

## 2026-10-31 — Phone top bar: labelled Profile button
**Done**
- Founder could not find Profile in the app: on phones it was only a small round icon at the top right. Now a pill
  with the icon and "Profile" / "प्रोफ़ाइल"; the top bar also keeps clear of the status bar (safe-area inset).
  Profile now has a "Subscription" row: plan name, status ("Free trial · 6 days left", "Active until …", "Free plan ·
  Upgrade any time") and a "Manage →" button to the plans page ("Subscription & usage"). Limit messages say "Upgrade
  your plan"; the Today trial note says "View plans". Shared text in `src/lib/planText.ts`.
- Profile page redesigned ("Profile & settings"): header card (initial, name, @username, email, plan pill), then cards
  for Personal details, Subscription, Password & security, Notifications, Parental consent (under-18s only; adults no
  longer see "not needed"), a full-width Sign out, and a red Delete account card.

## 2026-10-31 — Fix: Google sign-in in the Android app did not finish
**Found**
- Auth logs + `auth.flow_state`: Google sign-ins from the app succeeded at Supabase and a code was issued for
  `com.infinitemindai.app://auth/callback`, but the code was never exchanged. The app only listened for the return link
  while the sign-in page was open, and kept the PKCE verifier in the page's localStorage; if Android reloaded the app on
  return, the link was lost.
- Email-code sign-in still fails for everyone: SMTP `535 admin@infinitmindai.co.in has been restricted` (founder action).
**Done**
- The app now asks the server for the Google URL (`googleUrlForApp`, server action): the PKCE verifier is a cookie in the
  app's web view. `AppLinkHandler` (root layout, every page) catches the return link from `appUrlOpen` or the launch URL
  after a restart and opens `/auth/confirm?code=…`, where the server finishes the sign-in like on the web.
- Removed `/auth/adopt` and the in-page token exchange. `src/lib/auth/appLink.ts` (+ tests) parses the return link.
- No new APK needed (web change; the app loads the live site).
**Unsure**
- Needs a phone test after deploy: Google sign-in in the app should land on Today (or onboarding for a new account).
- Follow-up fix (same day): the app opened on "Something went wrong". Cause: Android keeps returning the link that
  launched the app (`getLaunchUrl`) on every page, so the handler re-sent an old code → `/login?error=link` → again, in
  a loop. Each return link is now used once (remembered in localStorage; no storage → never redirect). Reproduced and
  checked with a stub Capacitor bridge in Playwright against the live site and a local build.
- Second follow-up: still "Something went wrong" on the phone (the root-layout fallback, global-error). Cause: on the real
  Android bridge `App.addListener` returns the handle directly, not a promise, so `.then` threw inside the root layout.
  Now wrapped in `Promise.resolve` + try/catch (also `getLaunchUrl`, `Browser.close`); tested with direct, promise and
  throwing stub bridges: no error page. Lesson: stubs must cover both bridge shapes.

## 2026-10-31 — Payments (Razorpay, test mode first)
**Done**
- Plans page: Plus and Pro each have "₹… till NEET {year}" and "₹… for 30 days" (one-time, no auto-renewal). Buttons show
  only when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set; otherwise "Payments open soon".
- Flow: server action creates a Razorpay order at the config price (`src/lib/payments.ts` `orderTerms`: month = 30 days
  added to the same running paid plan; till NEET = day after the exam; no lower plan while a higher paid one runs) →
  Razorpay Checkout in the browser → signature checked on the server → `confirm_payment` turns the plan on.
  Webhook `POST /api/razorpay` (signature checked) does the same on `payment.captured`, and ends the plan on a full
  `refund.processed` (falls back to another running paid payment, else Free).
- Migration 0033 (applied, locked; tested locally): `payments` table (students read their own, server writes; kept with
  student_id null when an account is deleted, for tax), `confirm_payment`, `refund_payment` (service role only).
- CSP allows Razorpay only (script checkout.razorpay.com, frames api/checkout.razorpay.com, connect/img *.razorpay.com).
- Tests: prices, dates, lower-plan refusal, both signatures.
**Founder action**
- Razorpay account → Test mode → API Keys: put `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` in Vercel; Webhooks: URL
  `https://infinitmindai.co.in/api/razorpay`, events payment.captured + refund.processed, secret →
  `RAZORPAY_WEBHOOK_SECRET`. Redeploy, pay with a test card/UPI, check the plan turns on.
- Live mode needs Razorpay KYC (PAN, bank account, website with terms, privacy, refund and contact pages).
**Unsure**
- UPI apps may not open from inside the Android app (web view); cards and net banking work. Check on the phone.
- Not built yet: instalments, Autopay, top-ups, GST invoice, upgrade pro-rata (an upgrade starts a fresh period),
  parent pay link.

## 2026-10-31 — Plans in the app (Free / Plus / Pro) + 7-day trial + usage card
**Done**
- `src/config/plans.ts`: daily AI limits per plan from the pricing doc (Free 2/2/0, Plus 10/10/3, Pro 20/20/10 for
  doubts / explanations / study helper), prices for display, 7-day Plus trial. Replaces the single `AI_DAILY_LIMITS`.
- Migration 0032 (applied, locked): `profiles.plan`, `plan_until`, `trial_ends_at` (default now + 7 days; existing
  students got 7 days from today). Students cannot write these columns. Also grants insert on `username`: onboarding
  failed for students who chose a username on the sign-up form (bug from 2026-10-30, fixed).
- `src/lib/plans.ts` (+ tests): effective plan (paid → trial → Free), days left, India date, usage summary, plan
  suggestion. `src/lib/planServer.ts` reads plan and usage.
- AI helpers use the student's plan: Free answers doubts with the fast model; explanations stay on the main model (shared
  cache); study helper on Free shows "part of Plus and Pro". Limit messages link to `/plans`.
- New page `/plans`: current plan, trial days left, today's usage bars, "which plan fits you" after 3 active days, the
  three plans with prices. Link from Profile; Today shows a note when the trial has 2 days or less.
**Next**
- Payments (Razorpay test mode) set `plan` and `plan_until`; top-ups; refunds.
**Unsure**
- Limits are the pricing-doc numbers; adjust in config after 2–4 weeks of real use.

## 2026-10-31 — Direct APK link for testers
**Done**
- The Android workflow also publishes the APK to the GitHub release `android-test` (prerelease), so the phone can download it with a plain link:
  `https://github.com/mailkumar0609-ai/infinitmind-ai/releases/download/android-test/InfiniteMind-AI-test.apk`
  (works without a GitHub login only if the repository is public).
**Unsure**
- Run the Android workflow once after this change to create the release.

## 2026-10-31 — Google sign-in in the Android app
**Done**
- Web: unchanged (server starts Google sign-in).
- Android: the button opens Google in Chrome Custom Tabs (`@capacitor/browser`). Google returns to
  `com.infinitemindai.app://auth/callback`; the app exchanges the code (PKCE, verifier kept in the app's localStorage),
  sends the tokens to `POST /auth/adopt` (sets the website login cookies), then goes to `/today`.
- `mobile/scripts/add_deeplink.py` adds the intent filter to the generated Android manifest (run in `android.yml`).
- `@capacitor/app` and `@capacitor/browser` added to `mobile/package.json`.
**Founder action**
- Supabase → Authentication → URL Configuration → Redirect URLs: add `com.infinitemindai.app://auth/callback`.
- Google sign-in setup as in the previous entry.
- Rebuild the Android APK (GitHub Android workflow) and install it.
**Unsure**
- Not tested on a device yet. The deep link needs the rebuilt APK (intent filter). iOS needs a URL scheme in Info.plist later.

## 2026-10-30 — Continue with Google
**Done**
- "Continue with Google" button on the sign-in and sign-up pages (`src/lib/auth/google.ts`, `src/app/login/GoogleSignIn.tsx`).
  Supabase OAuth (PKCE) returns through `/auth/confirm`, then to `/today` (sign-in) or `/onboarding` (sign-up).
- Hidden inside the Android app (`window.Capacitor.isNativePlatform()`): Google blocks sign-in in embedded web views.
  Next step for the app: Chrome Custom Tabs via `@capacitor/browser` with an app deep link back.
**Founder action**
- Google Cloud Console → OAuth client (type Web application). Authorised redirect URI:
  `https://kqwmjzcjmvsanguwwgef.supabase.co/auth/v1/callback`. Consent screen name "InfiniteMind AI", privacy URL.
- Supabase → Authentication → Providers → Google: enable, paste client ID and secret.
- Supabase → Authentication → URL Configuration: Site URL `https://infinitmindai.co.in`; add redirect
  `https://infinitmindai.co.in/auth/confirm`.
**Unsure**
- Not yet tested live: the button shows an error until the founder action is done.

## 2026-10-30 — Sign-up emails blocked by the mail provider
**Done**
- Supabase auth logs (project kqwmjzcjmvsanguwwgef): every sign-up and sign-in code email fails with
  `535 User admin@infinitmindai.co.in has been restricted` (custom SMTP account restricted by the provider). No email is sent to anyone.
- Sign-up now says "This email already has an account. Sign in instead." when Supabase reports an existing account (it sends no email in that case; before, the page wrongly said "Check your email").
- Invalid email from Supabase shows the email error.
**Founder action (blocks all emails)**
- Fix the restricted sender at the mail provider, or switch Supabase → Authentication → SMTP Settings to another provider (for example Resend or Brevo) and send a test. Then sign up with a new address and check the email arrives.
**Unsure**
- The confirmation email template must contain the link ({{ .ConfirmationURL }} or {{ .TokenHash }}); check it after the SMTP fix.

## 2026-10-30 — Real sign-up page
**Done**
- "Sign up" is now its own page (`/signup`): email, username, password, confirm password, then "Create account".
  It creates the account with a password (`supabase.auth.signUp`) and emails a link to `/auth/confirm`, then `/onboarding`.
  The username is kept in the account's metadata and saved to the profile when onboarding is finished, so the
  student does not get the separate username step again. Sign-in page keeps username/email + password, with "New here?
  Create an account" and "Forgot your password? Sign in with an email code".
- Shared `confirmUrl` moved to `src/lib/auth/confirmUrl.ts`.
**Next**
- Live test on the phone: sign up, open the email link (in the app and in a browser), finish onboarding, check the
  username on the profile page.
**Unsure**
- The username is not checked for duplicates at sign-up; if another student takes it before onboarding, onboarding
  shows an error (the student then needs another username). Add a check if this happens.
- Relies on the Supabase "Confirm signup" email template containing the link (`{{ .ConfirmationURL }}` or token hash).

## 2026-10-30 — Simpler sign-in page
**Done**
- Login page redesigned: the InfiniteMind AI logo (stacked, centred) sits at the top, then "Sign in", the username/email
  and password fields, one full-width button, and "New here? Sign up with email" (6-digit code flow, unchanged).
  Hindi toggle moved below the form. `Logo` gained `size="xl"` and a `stacked` prop.
**Next**
- Founder checks the page on phone (Android app and browser) and sends a screenshot.
**Unsure**
- Nothing new in the backend; no migration.

## 2026-10-30 — Sign in with username and password
**Done**
- Founder request. Sign-in page: "Username or email" + password (default). New accounts and "forgot password" still
  use the 6-digit email code (it verifies the email, which parental consent and recovery need).
- After the first code sign-in and onboarding, `/setup-login` asks once for a username (3–20: a–z, 0–9, _ .) and a
  password (8–72, a letter and a number). Existing accounts are sent there on their next visit (`requireStudent`).
  Profile shows the username and has "Change password".
- Migration 0031 (applied, locked): `profiles.username` (unique, checked), `login_failures` (5 wrong tries → locked
  15 min; service role only), `email_for_login()` (service role only: username → email, never sent to the browser).
  `src/lib/validation/credentials.ts` + tests.

**Next (founder, important)**
- Supabase → Authentication → Rate limits: password sign-ins all come from the Vercel server, so raise "sign-ups and
  sign-ins" (default about 30 per 5 minutes) to a few hundred, or students get "too many requests" at busy times.

**Unsure**
- A student who signs in with the email code (forgot password) can then set a new password in Profile.

## 2026-10-30 — All student pages in the new look; Android test app
**Done**
- Cards across the student pages (Practice, Progress, NCERT, Ask, Plan, Mock, Coverage, Predict, report, cards…):
  white rounded cards with a soft shadow; highlight boxes in soft brand blue; section titles in Deep ink.
- `mobile/`: Capacitor 7 shell (app id `com.infinitemindai.app`, permanent once on Google Play) that opens the live app
  at /today, with the full-logo icon (adaptive, white) and a white splash; offline message page.
- `.github/workflows/android.yml` builds a debug-signed test APK on GitHub (artifact "InfiniteMind-AI-android-test",
  kept 30 days) on every change under `mobile/` or by hand.

**Next**
- Founder: install the APK on an Android phone and test. Play Store: account ($25), then a signed release bundle.

## 2026-10-30 — Full logo everywhere; signed-in pages polished
- Founder: use the full logo (with the mind's nodes). `Logo.tsx`: `LogoMark` (full; `simple` for tiny sizes) and
  `Logo` (mark + "InfiniteMind" bold ink + "AI" blue in Sora, self-hosted via @fontsource/sora, SIL OFL). Used in the
  side menu, phone top bar, page headers and the welcome page; app icons regenerated with the full mark.
- Signed-in pages: on laptops the content now starts next to the menu (no wide empty gap), wider (max-w-4xl);
  bigger page titles in Deep ink; Today's mission is a white card with a "Review day"-style pill, clearer reasons and a
  larger Start button; tiles softer and roomier; buttons rounded. Checked on a local preview at 1366 px and 390 px.

## 2026-10-30 — New welcome page
- Founder: the logo was hard to see and the page looked plain. `src/app/page.tsx` redone: white page, logo in the
  header and large in the centre, "Learn without limits", headline, one sign-in button, four real features (English +
  Hindi line each), footer with Privacy. Checked at phone and laptop width (local build).

## 2026-10-30 — Brand colours and the white-background logo everywhere; Ask in the tab bar
**Done**
- Founder: the white-background logo everywhere. Favicon, iPhone icon and installable-app icons are now the mark on
  white; app theme colour white.
- Brand palette `brand-50…950` in `globals.css` (Signal blue #3A5BFF, Deep ink #0E1440); buttons, links, focus
  rings, selected tabs/options, highlight boxes, the menu and citations use it. Green kept only where it means
  correct / done / mastered / saved (answer marking, NTA "answered" colour, mastery bars, success messages).
- Phone tab bar: Today · Practice (tests, mocks) · **Ask** (AI tutor) · Progress · NCERT. Logo in every page header.

**Next**
- Capacitor Android/iOS apps (needs the store accounts); AI key from the founder.

## 2026-10-30 — Logo in the app; installable app (PWA)
**Done**
- New logo (original drawing: infinity loop, blue learning loop + mint "mind" loop of nodes, the student at the
  centre; Sora font, SIL OFL; tagline "Learn without limits"). `src/app/Logo.tsx` in the top bar, side menu and home
  page; `src/app/icon.svg` (favicon), `apple-icon.png`, `public/icons/` (192, 512, maskable 512).
- `src/app/manifest.ts`: "Add to home screen" opens InfiniteMind full screen at /today (Android and iPhone);
  theme colour #0E1440. Proxy skips the manifest and icons.

**Next**
- Phone-first design pass in the new colours (buttons are still green), then the Capacitor Android/iOS apps.

## 2026-10-30 — Name corrected: InfiniteMind AI
**Done**
- Founder: the name is **InfiniteMind AI** (InfinitMind was a spelling mistake). Changed in the app (page titles,
  menu, emails, Hindi and English text), package name `infinitemind-ai`, docs and the pipeline's commit name.
- Left as they are (they are real addresses): the domain infinitmindai.co.in and admin@infinitmindai.co.in, the
  GitHub repo `mailkumar0609-ai/infinitmind-ai`, the Vercel project, and migration 0001's comment (locked).

**Next (founder)**
- If wanted: buy infinitemindai.co.in (or similar) and point it at Vercel; rename the GitHub repo and Vercel project.

## 2026-10-30 — Cheaper model for light AI jobs; students choose their daily study hours
**Done**
- `fastModel()` / `withModel()` in `src/lib/llm.ts`: explanation checks, the tutor's search-query rewrite and the study
  helper use `LLM_FAST_MODEL` (else `LLM_CHECK_MODEL`, else `LLM_MODEL`). Doubt answers, explanations and the strict
  question gate stay on `LLM_MODEL`. About 20–25% less AI cost per student with Sonnet + Haiku. 3 tests.
- Migration 0030 `profiles.daily_study_hours` (1–12, null = track default; applied, locked). `/plan` has a
  "Study hours a day" picker; the course's daily learning/practice split follows it. Test for the field.
- Exemplar Physics/Chemistry confirmed live after the pipeline run: Physics 78, Chemistry 118 approved.

**Next (founder)**
- Vercel: `ANTHROPIC_API_KEY`, `LLM_MODEL=claude-sonnet-5-5`, `LLM_FAST_MODEL=claude-haiku-5-5` (or
  `LLM_CHECK_MODEL`); redeploy. Change `CRON_SECRET`.

## 2026-10-30 — NCERT Exemplar Physics and Chemistry: 196 more practice questions
**Done**
- Downloaded the official Exemplar PDFs (68 files, ncert.nic.in; the site sends an incomplete certificate chain, so
  Let's Encrypt's YE1 intermediate was added to a local bundle, verification stays on) into data/raw/exemplar/.
- `scripts/data/exemplar_pc.py`: single-correct MCQs only (MCQ I / Type-I; Type-II has several answers), answers only
  from NCERT's answer pages, old Exemplar chapters mapped to today's ids (removed chapters out; p-Block x11/x07 kept).
  Lines are read with their fonts: any superscript/subscript, symbol font or broken formula → left out (368), as are
  figures, unparsed options and missing answers. 764 parsed, 590 in syllabus, 196 usable (Physics 78, Chemistry 118);
  8 spot-checked against the answer key by hand-reasoning, all right. Tests added.
- `exemplar_bank.py` now adds them (linked to NCERT lines, 578 in the bank); runs after the P/C lines in the pipeline.
  Loaded by `npm run db:load-ncert` as before.

**Next**
- The 368 formula questions could go live after the two-AI-check workflow (rule 1 style) if wanted.

**Unsure**
- No AI review of Physics/Chemistry Exemplar against today's NCERT (Biology had one); student reports withdraw.

## 2026-10-29 — OpenStax depth passages ("Go deeper" on every NCERT chapter)
**Done**
- Founder decision 2026-10-29: use OpenStax with the credit "Download for free at https://openstax.org" (rule 6
  updated; the GitHub sources are CC BY-NC-SA 4.0, founder informed).
- `scripts/data/openstax.py`: College Physics 2e, Chemistry 2e, Biology 2e from github.com/openstax (cache in
  data/raw/openstax/, not committed); exercises, summaries and glossaries left out; formulas kept as text. Each book
  section is mapped to an NCERT chapter by TF-IDF against NCERT passages (mean of the 3 closest; accepted at ≥ 0.10,
  or ≥ 0.06 and 1.2× the next chapter). 3,986 of 6,262 passages kept, 73 chapters. Test added.
- Migration 0029 `depth_passages` (applied, locked); `npm run db:load-openstax` (also in the weekly pipeline).
- NCERT chapter reader: "Go deeper (beyond NCERT)" fold-out, each section with its credit line; note that NEET
  follows NCERT where the two differ.
- The uploaded NCERT Physics/Chemistry zips are the textbooks we already had (47 chapter PDFs identical), not Exemplar.

**Next**
- Lesson mode uses these passages for depth (needs the Anthropic key). Exemplar Physics/Chemistry PDFs still needed.

**Unsure**
- Mapping is word-based: a few sections can sit in a neighbouring chapter (e.g. gases vs kinetic theory are split
  between Physics and Chemistry books). Unclear matches are dropped rather than guessed.

## 2026-10-29 — Meaning search, doubt tutor, grounded explanations, study agent
**Done**
- All 3,797 NCERT passages have embeddings (gte-small, 384-dim, edge function `embed`, pg_cron backfill; migrations
  0026–0027). `search_ncert_hybrid` fuses keyword and meaning search.
- Calibrated on real queries: relevant passages score 0.90–0.94 (photoelectric threshold, ethyne hybridisation);
  unrelated ones top out at 0.78–0.83 (cricket, fridge compressor), loosely related biology queries 0.81–0.85.
  `SEMANTIC_MIN_SIM = 0.85` kept: meaning hits only when clearly relevant, keyword search covers the rest. No migration.
- `/ask` doubt tutor, "Explain" on report cards (checked by a second model, cached, withdrawn at 2 reports) and the
  study agent on Today (migration 0028: daily limits 20/30/10, explanation cache and reports). Answers come only from
  numbered NCERT sources; citations checked in code.

**Next (founder)**
- In Vercel: `ANTHROPIC_API_KEY` (with credits), `LLM_MODEL`, optional `LLM_CHECK_MODEL`. Until then these show
  "AI help is off" and nothing else changes.

**Unsure**
- Biology meaning scores are flatter than Physics/Chemistry; revisit the cut-off once students' real doubts are logged.

## 2026-10-29 — Study tracks: a full course to NEET for Class 11, Class 12 and droppers
**Done**
- Track rules in `src/config/tracks.ts` (rule 3): Class 11 learns 11 then 12, 60% learning, 2 h/day, mock every 28
  days, 90 days final revision; Class 12 learns 12 then revises 11, 40%, 3 h, mock every 14 days, 75 days; dropper
  goes through everything again most-asked first, 20%, 6 h, weekly mock, 60 days. NEET date = first Sunday of May
  (approximate until NTA announces it).
- `src/lib/agents/course.ts`: deterministic planner. Each subject group runs in parallel; chapters share the learning
  window by NEET weight (past questions, 2021+ counted 3×, from `neet_profiles.json`), at least 2 days each.
  School tracks start on 1 April (school order); a dropper's course starts when they join (not before mid-June).
  8 tests; checked on the real 97 chapters (e.g. Class 12 today: Physics on semiconductors until 16 Nov).
- `/plan` page: "Your course to NEET {year}" above the 7-day plan: track, days left, daily learning/practice split,
  this period's chapter per subject (read + practice links), next mock, the whole course in a fold-out. EN + HI.
  Students without a stage are pointed to their profile. No database change (stage and target year already exist).

**Next**
- Lesson mode on top of the course (needs the Anthropic key). Optional: let students set their own daily hours.

**Unsure**
- A Class 11/12 student who joins mid-year sees the chapter school would be on; earlier chapters are assumed taught
  at school and come back in revision.

## 2026-10-29 — Strict quality bar for generated questions; NEET-level profile of every chapter
**Done**
- Founder decision 2026-10-29 (CLAUDE.md rule 4): `src/lib/agents/strictGate.ts` adds three checks to the existing
  gate. (1) Numerical answers are recomputed by code: the writer gives `calc`, a safe parser (no eval) evaluates it,
  the keyed option must match within 2% and no other option may. (2) NEET-level comparison: a reviewer model sees
  the drafts beside 3 recent real past questions from the same chapter; no verdict or "easier/off-pattern" → stays
  draft. (3) Must be linked to an NCERT passage. Wired into `src/lib/admin/generation.ts`; `checks` records
  `gate-v2-strict`. 7 tests.
- `scripts/data/neet_profiles.py` → `data/processed/neet_profiles.json`: 97 chapters, 5,335 past questions; per chapter
  the count, recent (2021+) count, style mix (recent ×3), numerical share, years asked, 5 recent example ids. For the
  lesson writer and generator. Test added.

**Next**
- Study tracks (Class 11 / Class 12 / dropper) in config + course planner; depth sources (Exemplar P/C, OpenStax).
- Lesson mode needs the Anthropic key and credits (founder).

**Unsure**
- Option-number reading handles common forms (4.2 × 10⁻³, 2.5e3, 3/4); unusual formats make the check fail closed
  (stays draft), never pass wrongly.

## 2026-10-29 — Deployed (infinitmindai.co.in); first home page of the day made faster
**Done**
- Live on Vercel at https://infinitmindai.co.in (www is the main address today); `/api/health` all true. GoDaddy DNS
  points to Vercel; app and sign-in emails sent from admin@infinitmindai.co.in (GoDaddy SMTP).
- First visit of the day sat on the loading screen (the page builds the day's mission, then the dashboard; the log
  showed 200 OK, no error). Paged reads now fetch 4 pages at once (`src/lib/db/pageAll.ts`, shared by the mission
  builder, cards and the test builder) and the reading-rank lookup runs its ~15 chunks in parallel. Test added.

**Next**
- Founder: change CRON_SECRET (it was in a screenshot); phone test incl. an under-18 sign-up and parent email.

## 2026-10-29 — Physics/Chemistry past papers: 1,998 hidden questions checked twice against the page image
**Done**
- Founder decision 2026-10-25 (CLAUDE.md rule 1): a flagged question may go live after two separate AI checks against
  the page image. 2,077 drafts with an answer were flagged (typed formulas 1988–2006 and 2026, damaged text
  2007–2025, missing figures).
- Check 1: for the ExamGOAL papers the earlier typing from the page image (or the PDF text layer); for 2007–2025 a
  rewrite from a tight crop of the question (`crop_q.py` method, scans re-rendered). Check 2: a separate helper
  compared the text with the crop and had to agree; disagreements went back for a re-fix and a new check.
- Every check unit had 2 planted errors (a changed digit or swapped options); 13 units that missed one had all their
  results thrown away and redone (planted-error test compromised for 2 early units that read the list; kept, as they
  also found real errors).
- Result: 1,998 questions pass (`pc_text_checks.jsonl`, applied by `apply_pc_checks.py`); 231 carry their figure
  (`public/diagrams/<id>.png`, the question crop). Still draft: 29 unfixable (crop cut off, option missing in the
  print), 28 figure questions without a clean crop (solution text or clipped figure), 22 unresolved, 17 with no answer.
- Loader: a figure question is clean once its figure is stored; subject always follows the paper's section.
- Token saving: lighter model for helpers, question crops instead of full pages, several questions per image.

**Next**
- Founder: try a few 2026 and 2024 Physics/Chemistry questions in the app (figures especially).
- The ~80 left: crops by hand or the clean question PDFs.

**Unsure**
- AI checks, not a human proofread; option order and digits were tested with planted errors, figures less so.
- Some checkers accepted charges clipped at the crop's top edge (2009 batch) as matching.

## 2026-10-25 — Greek letters in Physics/Chemistry NCERT text; consent records; NCERT text switch; MTG book
**Done**
- Greek letters: Symbol-font subsets without a Unicode map gave Latin letters for Greek in most Physics and Chemistry
  chapters ("q" for θ, "DS" for ∆S, "Lm" for Λm, "a-particle" for α-particle, "W" for Ω, "mC" for µC; about 1,400
  words). `ncert_sections_pc.py` now maps the Symbol font to Unicode, decodes the shifted Symbol subsets of Chemistry
  11 units 8–9 ("V" = σ, "S" = π, "E" = β, "P" = µ) and their shifted spaces and dashes, and turns Greek capitals
  that look Latin back into Latin ("∆Η" = ∆H). Every Greek letter count only went up (θ 301 → 422, ∆ 1,016 → 1,245).
- Unit 8 formulas: the Lassaigne test now reads "Na + C + N + S → NaSCN", "NaSCN + 2Na → NaCN + Na2S" (formulas that
  mix shifted small letters with raw capitals; a lone S for sulphur). Tests added in `test_pc_text_fixes.py`.
- Pipeline rerun, all gates ok. Physics line coverage 0.599 → 0.588, Chemistry 0.460 → 0.457 (questions now link to
  lines that read properly). 15 new cards checked (11 ok, 4 rejected): 608 Physics/Chemistry cards, all checked.
- Parental consent (migration 0025, applied and locked): each decision stores the notice version, relation (parent
  or guardian), declared birth year (18+), hashed IP and user agent; `consent_events` is an append-only trail;
  withdrawing consent erases the student's tracked activity (`erase_student_activity`). Consent form, bilingual
  confirmation email, privacy page and `COMPLIANCE.md` updated; SQL tests in `supabase/tests/consent_test.sql`.
- NCERT text switch: `NCERT_TEXT_MODE=extract` shows short excerpts with a link to the official NCERT PDF instead
  of full text (`src/config/content.ts`, `src/lib/ncertText.ts`), for use if NCERT does not grant permission.
- MTG book extract: it was never committed (gitignored from the start). It now lives only in the gitignored
  `data/private/` (or `MTG_BOOK_FILE`); the five offline scripts read it through `scripts/data/private_files.py`
  and stop with a message when it is missing. Only derived data is committed.

**Next**
- Deployment (delayed by the founder); the 12 disputed keys (left for later).
- Founder: NCERT permission request, lawyer review of the consent flow, DigiLocker before DPDP Rule 10 applies.

**Unsure**
- A few garbled display equations remain in Physics 12 units 7 and 9 (maths fonts drawn as pieces); they were
  unreadable before as well and carry no cards.

## 2026-10-25 — Answer keys: blind re-solve of live Physics/Chemistry 1988–2015
**Done**
- Blind re-solve by Claude (AI) of the 907 live Physics/Chemistry questions from before 2016 (keys from the ExamGOAL
  and coaching PDFs, never official). 878 solvable: 853 agree with the stored key, 26 disagree.
- After looking at each disagreement: 12 keys marked disputed (9 confident, e.g. 2009 q50 spring extension 2Mg/k,
  2015 q45 Cu2O reduced by Cu2S, 2012 q29 H3PO2 is monoprotic; 3 borderline), added to `manual_disputed.csv`,
  `key_status.sql` regenerated and the 12 updates applied in the database (disputed = left out of scoring). In the
  other 14 the stored key is defensible or my answer was wrong (e.g. the electron gain enthalpy order O < S < F < Cl).
- 29 not solvable as stored (figure, structure or reaction missing; options garbled, square roots and fractions lost)
  are flagged in `review_reason`; the loader takes them back to draft on the next pipeline run (live
  Physics + Chemistry: 1,282 -> 1,253).

**Next**
- Founder: attach official keys where they exist (CBSE AIPMT 2007-2015 final keys) so disputed keys can be settled.

**Unsure**
- One AI's answers; a disagreement only marks a key disputed, never changes it.

## 2026-10-25 — Damaged Physics/Chemistry NCERT text repaired
**Done**
- The old decoder (`ncert_sections_pc.py`) changed real text as well as the shifted glyphs: "pH" became "pe", "Kc"
  "hc", "Le Chatelier" "ie Chatelier", "Si" "pi", "kJ" "kg", "Gay-Lussac" "day-Lussac", "i.e." "iKe.", and so on
  (about 3,300 wrong words). Now fonts are told apart by their embedded subset name, and only fonts whose glyphs are
  shifted are decoded: whole for the shifted faces (Chemistry 11 units 4 and 8), word by word for mostly-real fonts
  with a few mis-mapped glyphs (units 7 and 9). Formulas are repaired too ("1a&l" = NaCl, "&+4" = CH4, "%r" = Br,
  "96(35" = VSEPR), and real formulas are never decoded ("NaOH" no longer turns into "kale"). Tests added.
- Pipeline rerun (all gates ok). 30 old lines are gone and about 290 lines are new or readable now; 149 questions
  link to a different line, mostly in Chemistry 11 units 4, 6 and 8 (spot-checked: the new links are as good or
  better, e.g. pH questions now land on pH lines).
- 162 cards made from the repaired lines were checked (40 ok, 7 better blank, 115 rejected): Physics/Chemistry now
  has 594 cards, all checked.

**Next**
- A few unit 8 lines still read oddly (lower-case sodium formulas in the Lassaigne test, "S bonds" for π bonds).

**Unsure**
- Blind backtest, Chemistry line forecast: 49% → 46% of 2022–26 questions inside the read-first list (Physics
  61% → 60%). The forecast did not get worse; the questions now link to lines that were unreadable before, so this
  is the more honest figure.

## 2026-10-25 — Physics/Chemistry practice cards checked and loaded
**Done**
- Checked all 2,604 Physics/Chemistry fill-in-the-blank card drafts (Claude review, `claude-review-2026-10`): 428 kept
  as made, 149 kept with a better key term as the blank (e.g. "Arrhenius", "Wheatstone", "Ziegler", "Gabriel"
  style terms), 2,025 rejected, 2 left unchecked. Rejections are mostly generic blanks ("radii", "reverse"), lines from
  exam questions in the Exemplar text, and lines with damaged text (see Unsure).
- `ncert_pc_lines.py` now applies the card check (same `line_card_reviews.json` as Biology): 579 cards, 577 checked.
- `load_ncert.mjs` now loads `line_cards_pc.jsonl` too. Before this, Physics/Chemistry cards were built but never
  loaded, so students had no Physics/Chemistry cards at all.

**Next**
- Fix the shifted-font text still left in Chemistry 11: "pe" for pH, "hc"/"nc" for Kc/Qc, "ie Chatelier" (unit 7),
  "D" for "a" and lower-case sentences in unit 8 (organic basics), "96(35" for VSEPR and "1+3" for NH3 (unit 4),
  and "pi"/"de" for Si/Ge in Physics 12 semiconductors. The same +29 code shift as before, but on single capitals.
  Cards on those lines were rejected; after the fix they can be made and checked again.

**Unsure**
- The check is by an AI, not a teacher; student reports still withdraw bad cards automatically.

## 2026-10-25 — Biology hot-paragraph practice cards checked
**Done**
- Checked the 1,887 new fill-in-the-blank cards made from hot-paragraph lines (Claude review, by
  `claude-review-2026-10`): 485 kept as made, 164 kept with a better key term as the blank (e.g. "mimicry",
  "tonoplast", "acetabulum", "ELISA"), 1,234 rejected (table fragments, garbled lines, generic blanks), 4 left
  unchecked (the better term sat in a neighbouring line). Verdicts merged into `data/processed/line_card_reviews.json`.
- Rebuilt `ncert_lines.py`: 1,758 Biology cards, 1,754 checked; the pipeline loads them on push.

**Next**
- Physics/Chemistry card drafts (~2,600) are still unchecked.
- Re-solve older live Physics/Chemistry questions (2007–2015, pre-2007).

**Unsure**
- The check is by an AI, not a teacher; student reports still withdraw bad cards automatically.

## 2026-10-25 — Launch basics: error log, e2e smoke test, security review; compliance audit
**Done**
- Migration 0024 `app_errors` (applied, locked) + `src/instrumentation.ts` onRequestError: server errors logged with
  no personal data; daily job alerts on >= 50 errors / 24 h and prunes after 30 days; weekly digest shows the count.
- `npm run test:e2e` (`scripts/e2e/smoke.mjs`): real browser, public pages render, 9 student pages redirect to
  /login, health check well formed. Passes locally; CI runs it once `NEXT_PUBLIC_SUPABASE_ANON_KEY` is a repo secret.
- Security advisors reviewed (`docs/OPERATIONS.md`); `docs/COMPLIANCE.md`: every content source, copyright risk
  (NCERT full text needs NCERT permission; past papers came via coaching PDFs), DPDP Rules 2025 (verifiable parental
  consent from about May 2027).
- Pipeline commit-back no longer fails when two runs touch the same derived files.

**Next (founder)**
- Add repo secret `NEXT_PUBLIC_SUPABASE_ANON_KEY`; uptime monitor on /api/health after deploy; Supabase Pro backups +
  one restore drill; leaked-password protection; decide on a staging database; NCERT permission request; lawyer review.

## 2026-10-25 — Answer keys: blind re-solve of live Physics/Chemistry 2016+; NTA key reader
**Done**
- `scripts/data/nta_key_pdf.py` (+ test): reads an official NTA/CBSE final key PDF into `data/raw/keys/<paper_id>.csv`
  for `official_keys.py`; refuses a wrong booklet code or an incomplete table. nta.ac.in is blocked from the session.
- Blind re-solve by Claude (AI) of the 391 live Physics/Chemistry questions 2016+: 375 solvable, 4 disagree with the
  source key (2020 q109 confident; 2018 q50, 2018 q90, 2022 q73 borderline) -> `manual_disputed.csv`, `key_status.py`
  now includes Physics/Chemistry keys (`key_status.sql` regenerated). 16 not solvable as stored (figure/structure
  missing, options garbled) -> flagged in `review_reason` so the loader takes them back to draft.

**Next**
- Apply the 4 disputed keys in the database (needs the founder's approval of the SQL prompt).
- Founder: attach NTA final keys 2019 P1, 2020 E1, 2021 M1, 2022 Q2, 2023 E1, 2024 Q1, 2025 45 (+ CBSE 2016-2018).
- Re-solve the live 2007-2015 and pre-2007 Physics/Chemistry questions (~900).

**Unsure**
- The re-solve is one AI's answers; disagreements only make a key disputed (not scored), never change it.

## 2026-10-25 — Biology: questions linked to all their lines; hot-paragraph study mode
**Done** (founder: Biology steps 1-4)
- Step 1 `scripts/data/line_links_multi.py`: match / statement / assertion / multi-statement questions are split into
  parts, each linked to its NCERT line (2,137 links, 275 questions with 2+ lines; `question_lines_multi.jsonl`). The
  Biology reading order now learns from all of them (pipeline; still judged on the primary line). Promoted
  `line-mix-2-0.25-1-book0.05` (test 0.412 -> 0.421). Blind 2024-2026, 25% / 50% / 75% of NCERT: 50/71/87% -> 52/74/90%
  (primary line); 54/75/90% -> 57/79/92% when a question counts as covered once half its facts are read.
- Step 2 `scripts/data/ncert_figures_bio.py`: 256 NCERT Biology figures, captions + labels read by OCR (tesseract) from
  the diagrams (`ncert_figures_bio.jsonl`). As ranked lines they added 4% reading for no gain, so they are not in the
  reading order; they are shown with their paragraph in the new page.
- Step 3 chapter-quota reading order: tested (4 variants), within ±1-2 points; not adopted.
- Step 4 hot paragraphs: `scripts/forecast/paragraph_plan.py` (pipeline stage + gate "hot paragraphs hold most
  questions" >= 60%), migration 0023 (`paragraph_forecasts`, kinds `paragraph*`, `hot_paragraph_progress`; applied and
  locked), loader, page `/ncert/paragraphs` (every line of each asked paragraph with status, its figures, a practice
  deck `/cards?pack=paragraph&p=<id>`), NCERT hub tile, en + hi strings. Track record 2022-2026: Biology hot paragraphs
  = 60% of NCERT, 85% of questions; Physics 45% / 77%; Chemistry 47% / 71%.

**Next**
- Founder: try `/ncert/paragraphs` on a phone; figure labels come from OCR and are marked as such.
- Cards exist for about 1 in 6 lines; hot-paragraph lines without cards need cards (generator + quality gate).

**Unsure**
- Part links are automatic (spot check ~13/18 right at the chosen cut-off); not hand-reviewed.

## 2026-10-25 — Practical chemistry: NCERT Lab Manual notes (4 units)
**Done**
- Read four official NCERT Laboratory Manual Chemistry XII units through the web reader (the session shell cannot reach
  ncert.nic.in; the site then blocked the reader): 6 redox titration, 9 inorganic preparations (Mohr's salt, potash alum,
  trioxalatoferrate), 10 organic preparations (acetanilide, p-nitroacetanilide, azo dyes), 11 carbohydrate / fat /
  protein tests. Saved as our own study notes in `data/raw/lab_manual/` (not a copy of the manual).
- `exemplar_sections_pc.py` turns each note block into a section of che12-x17 (Principles Related to Practical
  Chemistry); 13 sections. Links: 10 questions now reach practical text, including 2024 Mohr's salt and 2026 potash alum
  / KMnO4-oxalic acid / phenolphthalein. Pipeline promoted Chemistry `line-mix-1-0.25-0.25-book0.1-chemistry`
  (test coverage 0.486 -> 0.491).

**Next**
- Founder: attach lelm107 (salt analysis), lelm108 (functional-group tests), kelm206 (acid-base titration), kelm207
  (qualitative analysis); the 2024-2026 cation-group, acetate and phthalein-dye questions need them.

**Unsure**
- Notes were written from the web reader's account of each unit, not checked page by page against the PDF.

## 2026-10-25 — Biology never-asked lines: tested, no model gain; lab manual still pending
**Done**
- Biology 2022-2026: 40% of questions hit a line asked before, 40% a new line in an asked paragraph, 13% a new paragraph
  of an asked section, 7% a new section. A text model of "what the setter asks" (TF-IDF + logistic regression, rolling,
  blended by rank) gave top 25% 43% -> 43%, top 50% +3; never-asked-line questions in the top 25% = 26% (random 25%).
  Not adopted. Write-up: `docs/SETTER_PATTERNS.md`.
- Lab manual: NCERT site unreachable from the session; only unofficial mirrors online (rule 6). Not added.

**Next**
- Founder: attach the NCERT Chemistry lab manual PDFs (Class 11 + 12) to add practical chemistry.
- Product: for Biology, a paragraph-complete practice mode (every line of the asked paragraphs, 59% of NCERT, ~80% of
  questions) instead of chasing single lines.

## 2026-10-25 — Toward 90%: learned setter model (Physics), Chemistry text repaired, p-Block from Exemplar
**Done** (founder: split the 90% problem into parts; parts 1-4)
- Blind year-by-year test 2016-2026 (each paper predicted from earlier papers only, denominator = whole paper).
  Details in `docs/SETTER_PATTERNS.md` (Oct 25 section).
- Physics: new `scripts/forecast/setter_model.py` (LightGBM on repeat history, gaps, book density, line kind), a second
  pipeline challenger (must beat the mix by 1 point). Live for Physics as `line-setter-v1-physics`: top 25% of NCERT
  62% -> 67%, top 50% 78% -> 82% (2016-2026); 2022-2026 linked questions 56% -> 71% at 25%, 90% at half of NCERT.
- Chemistry: units 4 and 8 of Class 11 were mostly scrambled (shifted font codes) -> decoded in `ncert_sections_pc.py`
  (170 -> ~500 and 69 -> ~450 lines; also stops the old decoder breaking SN2, [H2O], BF3). p-Block 13-14 and 15-18
  (syllabus, not in books) now read NCERT Exemplar text (`exemplar_sections_pc.py`, `ncert_sections_extra_pc.jsonl`;
  loader loads it and prunes stale Physics/Chemistry lines). Chemistry 2016-2026 top 25%: 42% -> 50%, top 50% 56% -> 66%.
- Paragraph-level prediction tested and not adopted (costs more reading for less coverage). Biology unchanged.
- New tests `scripts/data/test_pc_text_fixes.py`, setter-model test in `test_line_forecast.py`.

**Next**
- Chemistry lab manual (practical chemistry, ~4 questions a year since 2024): NCERT site unreachable from the session.
- Biology never-asked lines: the remaining gap (about half of each paper).

**Unsure**
- Removing stale Physics/Chemistry lines also removes students' progress on those (garbled) lines.
- Old garbled Chemistry passages (ncert_chunks) are not pruned (generated questions may reference them).

## 2026-10-24 — Source trace 2015–2026: how NEET questions are set; book signal added to the reading order
**Done** (founder: "trace them from where they are being taken ... learn the mind of the question setter")
- Traced all 2,298 questions 2015–2026 (Physics, Chemistry, Biology; NEET 2026 and the re-exam) to NCERT line/paragraph,
  NCERT exercise/example, NCERT Exemplar and earlier papers; each labelled by Claude (AI), year by year
  (`data/analysis/source_trace/labels/`, scripts in `scripts/analysis/`). Findings: `docs/SETTER_PATTERNS.md`.
- Main patterns: 98% trace to NCERT (current or old book) or an earlier paper; removed-NCERT content fell from ~1 in 3
  Chemistry / 1 in 8 Biology questions to 1–7% from 2024; Biology 83% NCERT text since 2024; Chemistry applied concepts
  30% → 55%; ~1 in 8 Physics questions (1 in 6 in NEET 2026 main) is nearly an NCERT exercise/example/Exemplar problem;
  half the paper is now match/statement/assertion framing; Biology repeat gap median 6 years.
- New forecast signal `scripts/forecast/book_signal.py` (8,557 book problems, `data/processed/book_questions.jsonl`):
  book problems per NCERT paragraph, weight tuned on 2017–2021, champion/challenger in the pipeline. Test 2022–2026,
  top 25% of NCERT: Physics 56% → 62%, Chemistry 53% → 55% (better in 4 of 5 years); Biology chose weight 0 (no gain).
  Pipeline run passed all gates; new versions `line-mix-0.25-0-0-book0.1-physics`, `line-mix-2-0.25-0.25-book0.1-chemistry`
  (`models.ts` defaults and `READ_FIRST_BACKTEST` updated). Tried and not adopted: half-life 4/16 (±1–2 points).

**Next**
- GitHub pipeline publishes the new Physics/Chemistry reading orders on push.
- Possible: a "book problems" practice pack for Physics/Chemistry (NCERT exercises + Exemplar on high-probability
  paragraphs); multi-fact framing practice (match/statement) built from one NCERT paragraph.

**Unsure**
- Labels are one AI labeller's judgement with no second check (treat shares as ±5 points). Physics papers have 33–47
  traced questions of 45–50 (figure-only or damaged ones missing).

## 2026-10-24 — Full NEET: Physics + Chemistry tagged, linked to NCERT, forecast, and in every screen
**Done** (founder: "make the system function as a whole, not just Biology"; CLAUDE.md rule 1 = full NEET)
- NCERT: downloaded the rationalised Physics and Chemistry books (Class 11 + 12, 47 chapters) and split them into 786
  sections (`scripts/data/ncert_sections_pc.py`, font-based headings; decodes the shifted font of Chemistry unit 8).
  Concept map `ncert_pc_concepts.py`: 61 chapters (incl. removed chapters and two "x" chapters in the NEET syllabus
  but not the books: p-Block 15–18, practical chemistry), 209 concepts.
- Tags: all 3,347 Physics/Chemistry questions tagged; every tag checked by Claude (AI), about 1 in 3 corrected
  (`pc_tag_reviews.json`). NEET 2026 Biology (89) tagged and added to the Biology files.
- NCERT links: 2,766 passages, 17,262 lines, 2,994 question→line links weighted by the checked concept
  (`ncert_pc_lines.py`; spot check ~22/30 good). Physics/Chemistry line cards are built but NOT loaded (need the check).
- Forecasts per subject (pipeline, gated like Biology): reading order Physics 53% / Chemistry 43% of questions in the
  read list vs section ranking 43% / 32%; topic models Brier 0.200 / 0.206. Read-first track record per subject
  (`line_repeat_test.py --subject`): top 10% of NCERT held Physics 49%, Chemistry 33%, Biology 30% of questions.
- Migration 0022 (applied, locked): per-subject kinds in `active_models`.
- App: `neetPattern.ts` has SUBJECTS / SUBJECT_GROUPS, Physics/Chemistry mock and past-paper patterns, a chapter-test
  pattern for all subjects, chapter-id checks for all subjects. Test builder: full NEET mock (paper order Physics →
  Chemistry → Botany → Zoology) or one subject; chapter tests from any subject. Daily-mission mock and the weekly
  all-India mock are the full 180-question paper. Predictor: per subject (Physics /180, Chemistry /180, Biology /360)
  and a total /720 once every subject has enough answers. Reading order, coverage, 7-day plan, missions and NCERT
  search use every subject's model. Generator and checker prompts name the passage's subject. Strings (en + hi).
- `supabase/data/past_paper_tests.sql`: one Physics and one Chemistry test per past paper (approved questions only).
- Clean imports go live on load (rule 1): Physics 590, Chemistry 708, NEET 2026 Biology 43 have an answer and no
  damage flag; typed-from-image questions stay draft.
- New test `scripts/data/test_pc_curriculum.py`; concept sections fixed where the PDF has no heading (7.7) or the
  section was removed (Physics 11, 2.5 relative velocity).

**Next**
- Published by the GitHub pipeline and checked in the database: live questions Physics 590, Chemistry 708 (599 in
  the current syllabus), Botany 1,298, Zoology 1,116; NCERT lines Physics 10,038, Chemistry 7,224, Biology 6,892;
  all nine active models with their forecast rows. `past_paper_tests.sql` run: 28 Physics + 31 Chemistry past-paper
  tests (12–45 questions each) and the NEET 2026 Biology paper. This week's all-India mock is still the Biology one;
  from next Monday it is the full paper.
- Check the typed-from-image questions (598 Physics, 475 Chemistry, 45 Biology) against the page images so they can go
  live; check the Physics/Chemistry line cards, then load them.
- Figures for the 177 figure questions.

**Unsure**
- Past-paper Physics/Chemistry tests only hold the clean questions (often 30–40 of 45); titles show the count.
- Line links for numericals are weaker than for Biology facts (the question shares few words with the NCERT line).
- Answer keys for Physics/Chemistry are from the source compilations (rule 1 founder decision for 2026).

## 2026-10-24 — AIPMT 1988–2006 + NEET 2026 + 2026 re-exam (founder's ExamGOAL PDFs)
**Done**
- Founder uploaded 21 ExamGOAL "PYQ PDF" files. They draw every formula as graphics (text layer: "If and denote …"),
  so each question with formula graphics (1,191 Physics/Chemistry + 46 Biology) was rendered and typed in Unicode from
  the image by Claude (AI) (/home/claude/pyq/old/tr, trb). The rest come from the text layer. Answer letters from the key
  printed in each PDF (digits 6/8 have no text mapping there; numbers repaired by sequence; checked: no gaps).
- `scripts/extract/examgoal_papers.py` → `physics_chemistry_examgoal.jsonl` (1,748: 926 Physics, 822 Chemistry;
  AIPMT 1988–2006 = 1,573, NEET 2026 = 88, re-exam = 87) and `biology_2026_main.jsonl` (89; 45 Botany / 44 Zoology by
  NCERT unit). Left out: 34 whose options are pictures only (nothing invented) and 1 Biology question filed under
  Chemistry (2003 "Chargaff"). 143 need a figure, 6 have no answer ("Scan QR" in key, or two accepted answers).
- q_no = ExamGOAL number (subject-wise, out-of-syllabus questions removed) → paper ids end in `_EG` so they never collide
  with booklet-numbered papers (2005 Biology is already 2005_AIPMT_prelims_X q101–200). DATA_FORMAT.md updated.
- All drafts with needs_review (rule 1; typed text to be checked). `npm run db:load-physics-chemistry` loads all four
  files (drafts only; refuses anything else); added to the pipeline publish step. Tested locally: live questions and
  tests unchanged (2,191 / 1,924).
- Spot check: 20 random typed questions vs. the page and key, numericals worked out: 20/20 right.
- 2026 re-exam Biology (already live) cross-checked against the ExamGOAL key: every one that could be matched agrees.

**Next**
- NEET 2026 main Biology: topic tags + official NTA key, then it can go live and join the forecasts (it changes the
  2027 forecast inputs, so it waits for the pipeline's checks).
- Physics/Chemistry screens: show the figure for the 177 figure questions.

**Unsure**
- Answer keys are ExamGOAL's (a coaching compilation), not NTA/CBSE final keys.
- NEET 2026 papers: each shows 44 Physics questions (one missing in ExamGOAL's file).

## 2026-10-24 — Physics and Chemistry past-paper questions 2007–2025 (as drafts)
**Done** (founder request; CLAUDE.md rule 1 updated: data only, no Physics/Chemistry screens yet)
- Source: the same 19 papers as Biology (2007–2025 "answers & solutions" PDFs; 2023–2025 are scans → OCR, 2025
  pages 1–45 newly OCR'd, best of two OCR modes kept per question). There is no 2026 full paper here (the 2026 file
  had only the 90 Biology questions).
- Each paper's non-Biology questions sit in two fixed blocks; which is Physics and which Chemistry was checked per
  year by subject vocabulary (clear margins every year; 2012, 2015 and 2020 are Chemistry first).
- `scripts/extract/physics_chemistry.py` → `physics_2007_2025.jsonl` (783) + `chemistry_2007_2025.jsonl` (816):
  1,599 of 1,810 questions. 111 could not be found in the text; 100 had an empty stem/option and are listed in
  `physics_chemistry_not_imported.jsonl` (nothing invented). Only the question and the answer letter are kept.
- Quality flags on every question (`review_reason`): needs a figure, symbol/OCR noise, formula split over lines,
  expression cut off, sub/superscripts lost or scrambled, √/fraction lost, start of question lost, looks like Biology.
  775 have no flag. Hand check of 25 unflagged: 18 fully right — the rest lost a superscript (1.013 × 105 for 10⁵),
  a √, a φ, or a reaction arrow. **So even unflagged questions must be checked before going live.**
- `npm run db:load-physics-chemistry` (also in the pipeline's publish step): new questions as `draft`; status of
  existing rows is never sent, so later approvals survive re-runs. Tested locally: Biology tests and live questions
  unchanged; a signed-in student sees 0 Physics/Chemistry questions.

**Next (when Physics/Chemistry screens are built)**
- Show each question as an image of the original question (crop from the PDF page) and keep the text for search —
  text extraction cannot reliably carry formulas, structures and circuits. Better still: the official NTA question
  papers (2019+ are published by NTA) and NTA final answer keys.
- Answer keys are the ones printed in the source PDFs (coaching solutions), like Biology before its cross-checks;
  check against official keys before approval (rule 5).
- NCERT Physics/Chemistry chapters and topic tags; then forecasts.

## 2026-10-23 — Full test run as a student, parent and founder (migration 0021, applied)
**How**: a private local Supabase (Docker) with all 21 migrations and the real data (1,810 past-paper questions,
382 Exemplar, 6,892 NCERT lines, 1,100 cards, forecasts), the production build, a phone-size browser, and a local
mail catcher. Nothing touched the live database except migration 0021.

**Worked**: all migrations on a fresh Supabase; data loaders; sign-in by link and by code; under-18 onboarding →
parent email (English + Hindi) → parent agrees → student unlocked; tracking blocked before consent; first mission
built at once; mission test, chapter test (Exemplar questions included), NEET 2024 with Section B over-answered
(first 10 counted, marks right); report card; memory model (only answers ≥ 15 s count; S = 2 / 0.5 as designed);
cards (Correct, "comes back in 2 days"; matching forgives case/plural/one typo, keeps ATP≠ADP, mitosis≠meiosis);
2 reports withdraw an Exemplar question and the weekly publish does not bring it back; Hindi interface; admin pages;
daily / weekly / content jobs (401 without the secret), parent weekly email, founder digest.

**Fixed**
- **Account deletion failed** for any student with a personal test (every daily mission makes one):
  `tests.created_for` had no ON DELETE rule. Migration 0021: cascade; `questions.reviewed_by` set null.
- **Onboarding crash for under-18s** when email is not configured (EMAIL_PROVIDER defaults to console, which throws
  in production): `sendEmail` never throws now; a failed consent email removes the request so the profile shows
  "not asked yet" + resend. `/api/health` now reports `email` and `cron` readiness. DEPLOY.md: EMAIL_PROVIDER required.
- **Sign-in email had no code** (Supabase default template = link only; links opened in Gmail's in-app browser fail
  on phones). DEPLOY.md step 4.4: Magic Link template with `{{ .Token }}` (tested).
- "Date.now() while prerendering" errors on every signed-in page: `await connection()` in `getSupabaseServer`.
- Founder digest said "daily job succeeded only 1 of 7 days" on day one: counts only days since the first run
  (`dailyJobProblem`, tested).
- Admin pages still said generated questions wait for the founder's approval; `/admin` was a 404 (now → /admin/quality).
- Plan showed "Strength 30%" before any answer (the starting guess); hidden until there are results.

**Next / for the legal drafts**: the consent text lists what is stored but not the daily mission emails or the
per-line revision history (line_reviews) — add both. Card page before consent says "You can start tests…" (wording).

**Unsure**: the 2026 re-exam file (90 questions) is in a different format from questions_to_sql.py; it is in the live
database but could not be rebuilt locally with that script.

## 2026-10-23 — NCERT Exemplar question bank + Exemplar style examples for the generator (migration 0020, applied)
**Done**
- `scripts/data/exemplar.py`: reads the official NCERT Exemplar Biology PDFs (Class XI 22 chapters, XII 16) and the
  official answer chapters → `data/processed/exemplar_questions.jsonl` (585 MCQs). Old Exemplar chapter numbers are
  mapped to today's NCERT chapters; the six removed chapters are out of syllabus. Questions with a figure, a parse
  problem or no official answer are kept out (rule 5). 490 in syllabus, 485 clean.
- Review of all 485 against current NCERT text (Claude, AI — not a teacher): 103 dropped
  (`data/processed/exemplar_reviews.json`, reason per question): topics removed from NCERT (plant families,
  earthworm/cockroach, succession, biomes, sense organs, photoperiodism…), beyond NCERT, official key contradicts
  NCERT (e.g. ETS location, lymphocytes vs basophils, lungs' pleura), or text garbled in the book.
- `scripts/data/exemplar_bank.py` (new pipeline stage): 382 questions, each linked to its NCERT line with the same
  matcher as past papers → `exemplar_bank.jsonl`. Practice only: never feeds tiers, reading order or forecasts.
  Gate: the bank may not shrink below 90% of the last good run.
- Migration 0020: `questions.source` allows `'exemplar'` (needs ncert_ref + answer). `load_ncert.mjs` upserts them
  (key_status official), approves new ones, keeps report-withdrawn ones withdrawn, rejects ones dropped later, adds
  their line links. Student reports (2) can withdraw an Exemplar question (the text came from a PDF); answer
  statistics cannot. CLAUDE.md rule 4 updated.
- Generator (`gen-v2`): up to 3 same-chapter Exemplar questions in the prompt as STYLE ONLY examples
  (`pickStyleExamples`: same style first, rotates per passage); the near-duplicate check covers them, so a copy is
  dropped. 3 new tests.

**Next**
- Push → the pipeline workflow publishes the bank to Supabase (no local `.env.local` here).
- Exemplar short-answer questions could become line cards later (only MCQs are used now).

**Unsure**
- Some Exemplar keys were judged against NCERT wording by an AI; borderline ones were dropped rather than kept.
- Exemplar questions now also enter daily missions with past papers; watch whether they crowd out PYQs.

## 2026-10-22 — Memory model for revision timing (migration 0019, applied 2026-10-22 23:05 IST)
**Done**
- `src/lib/lines.ts`: fixed rule (2 right answers 3 days apart; fade after 30 days) replaced by a per student–line
  memory model. Stability S = days until recall falls to 90%; R = 0.9^(t/S). First answer S = 2 (right) / 0.5
  (wrong); right later → S × clamp(1 + 1.5·(1−R)/0.1, 1.1, 4) (on time 2.5×, cramming ~1.1×, late up to 4×); wrong →
  S × 0.3, mastery lost. Mastered = S ≥ 21 days and recall ≥ 80%; fading = was mastered, recall < 80%. Old rows are
  read with a stability from their history (`stateFromRow`). Constants in `MEMORY` (starting values, to be tuned).
- Card deck (`dueCards`): due lines first (tier weight × (1 − recall)), then up to `NEW_PER_DAY` (15) new lines a
  day in reading order; lines not yet due are skipped. Repeat pack uses the same queue without the new-line cap.
  After each card the student sees when the line comes back ("in 5 days").
- Every real answer on a line (card or question) is logged in `line_reviews` with the predicted recall;
  `memory_calibration()` compares predicted and actual recall in 10 bands — shown on /admin/quality.
- Migration **0019** (tested locally, legacy backfill + new mastered/fading rule in `line_coverage()` and
  `read_first_progress()`): memory columns on `line_mastery`, `line_reviews`, `memory_calibration()`.
- Help text (EN/HI) on Coverage and Cards updated. Tests: memory model, spacing effect, lapses, legacy rows, queue.
**Next**
- 0019 applied via the reconnected Supabase connector (no line_mastery rows existed yet, so nothing to backfill) and
  locked in `supabase/migrations.lock.json`. Advisors: only known items (server-only tables without policies).
- Founder: attach NCERT Exemplar Biology 11 + 12 (English) and NCERT Biology 11 + 12 in Hindi (and the English
  textbook PDFs again, for figures) → Exemplar-style questions, diagram questions, Hindi cards.
- With pilot data: fit the MEMORY constants per line tier from `line_reviews` (pipeline stage).
**Unsure**
- Mastery is stricter now (about 3 well-spaced right answers over ~3 weeks), so coverage numbers will look lower
  than before — that is the point: it reflects what a student will still know.

## 2026-10-22 — Maximum automation: CI, data pipeline with gates, model auto-promotion, monitoring, AI budget (0018)
**Done**
- **CI** (`.github/workflows/ci.yml`): every push/PR runs migration lock, lint, typecheck, tests, build, Python tests.
- **Migration lock** (`supabase/migrations.lock.json`, `npm run check:migrations`): fails if an applied migration
  is edited, deleted or renumbered (tamper test passed). 0001–0018 locked.
- **Data pipeline** (`scripts/pipeline/run_pipeline.py`, `npm run pipeline`, ~50 s): tests → links → lines/cards →
  line reading order (champion/challenger on test years) → section plan → topic forecast → gates (counts and
  accuracy vs last good run, line beats section, one target year). Reproduces every published file byte for byte.
  Report `data/processed/pipeline_report.json`, registry `data/processed/models/registry.json`. Years come from
  the data (a 2027 paper moves all windows on). Gate tests `scripts/pipeline/test_pipeline.py`.
- **GitHub pipeline workflow** (`pipeline.yml`): Mondays 02:00 IST + on data/script changes + by hand; publishes
  with `db:load-ncert` + new `db:load-forecasts` (skips unchanged models, switches `active_models`), commits rebuilt
  data, logs failures (`scripts/db/log_run.mjs`).
- Migration **0018** (applied, tested locally): `agent_runs`, `llm_usage` + `record_llm_usage()`, `active_models`
  (seeded s7-recency-v3 / sec-recency-v1 / line-mix-v1, 2027). App reads models from there (`src/lib/models.ts`):
  missions, weekly mock prediction, generation sections, reading order, read-first page.
- **Monitoring** (`src/lib/agent/runs.ts`): crons wrapped in `runJob` (logged; crash or failed step → email to
  ADMIN_EMAILS); Sunday founder digest with a "Needs you" list (daily job misses, pipeline stale > 10 days, AI budget
  ≥ 80%, no API key, many reports). `/admin/quality` shows runs, usage and models.
- **AI budget** (`src/lib/llmBudget.ts`, `LLM_MONTHLY_TOKEN_BUDGET`, default 3M tokens): automatic generation and
  checks stop at the cap; usage recorded per purpose.
- `docs/AUTOMATION.md`: every job, every check, one-time setup, what still needs a person.
- Verified on GitHub: CI green (app + data jobs). CI caught that typecheck needs generated route types on a clean
  checkout → `typecheck` is now `next typegen && tsc --noEmit`. Data pipeline green on GitHub (rebuild + all gates
  + its own commit; publish skipped until secrets exist). Only lgbm/ensemble backtest scores differ slightly between
  machines (randomness); the live recency forecast and all published files are identical.
**Next**
- Founder (once): GitHub secrets `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; Vercel env per
  AUTOMATION.md; run "Data pipeline" once from GitHub Actions. Then deploy.
- Later: automate adding a new paper (extraction + tagging) — the last yearly manual job besides the official key.
**Unsure**
- Vercel plan limits on cron duration (routes ask for 300 s); if the daily run times out, lower CONTENT_QUESTIONS_PER_RUN.

## 2026-10-22 — Automatic approval with safety nets (migration 0017; CLAUDE.md rule 4 changed by founder)
**Done**
- Founder decision (no teacher available): generated questions and line cards are approved automatically when every
  check passes. CLAUDE.md rule 4 updated; rule 5 (official keys only) unchanged; past-paper questions never touched.
- `src/lib/agents/qualityGate.ts` (`gate-v1`): question approval needs no generator warnings + blind solver = key +
  strict checker (sees the key, passage only) ok. Card rules (no blank / >3 blanks / headings, tables, page headers /
  >60 words) block 0 of the 1,100 reviewed cards; context problems go to the card checker LLM. Health rules:
  ≥30 answers and (≤25% correct with ≥50% on one wrong option) or discrimination < −0.05 → withdraw. Tests added.
- Generation (`src/lib/admin/generation.ts`) auto-approves passing drafts (`auto_approved`, review_note automatic);
  the rest stay drafts with the reasons in `review_reason`.
- `src/lib/agent/content.ts` Content Agent, run at the end of the daily cron (also `/api/agent/content`):
  health sweep, check new cards (rules + LLM, 100/run), write up to `CONTENT_QUESTIONS_PER_RUN` (default 6) new
  questions for high-probability sections (forecast ≥ 0.3, < 6 generated). Daily route `maxDuration = 300`.
- "Report a problem" on the test report (each question) and after each card; 2 different students → withdrawn
  (generated questions and cards; PYQ reports only listed). 30 reports per student per day max.
- Migration **0017** (applied, tested locally): `auto_approved`, `withdrawn_reason/at` on questions and line_cards,
  `content_reports`, `question_item_stats()` (service role only). Loader: checked cards go live automatically,
  live cards that fail the check are withdrawn (the 10 weak earlier approvals), withdrawn cards are kept as a record.
- `/admin/quality`: read-only record of what went live, what was taken back and why, open reports.
**Next**
- Founder: `git pull`, `npm run db:load-ncert` → 1,100 cards go live. Deploy so the daily Content Agent runs; add
  API credit (generation and the card checker need it; without it they skip safely).
**Unsure**
- Automatic checks are LLM-based and can miss errors; the reports and statistics are the backstop. Statistics need
  ≥30 answers per question, so early on reports matter most.

## 2026-10-22 — Line cards checked by Claude; bulk approve on /admin/cards (migration 0016)
**Done**
- Every one of the 2,074 draft line cards read by Claude (AI, not a teacher), gold lines first, then by reading rank:
  1,034 ok, 66 fixed (blank moved to the key term, e.g. "differ" → "cell wall", "digestive" → "gizzard"), 974 left
  out (weak blank, "it/this/they" with no referent, tables/headings/figure labels inside the sentence, ambiguous lists).
  Stored in `data/processed/line_card_reviews.json` (keyed by line + the auto blank it judged).
- `ncert_lines.py` applies the reviews → 1,100 cards, all `check_ok` (195 gold, 905 high; 392 on top-10% read-first
  lines, 515 on lines asked before). Test `test_card_reviews`.
- The 47 cards approved earlier were checked too: 10 flagged (garbled Five Kingdoms table, "differ", "digestive",
  "precursor", "gametes", "floral", "limbs", "eukaryotic", two with section numbers, one "It …"). Not changed by
  Claude — shown to the admin.
- Migration **0016** (applied): `line_cards.check_ok / checked_by / check_note` (students cannot read them).
- Loader: upserts card checks (status never sent, so approvals stay), copies checks onto approved cards, deletes old
  automatic drafts that are unchecked or failed.
- `/admin/cards`: "Approve all N checked cards" (10 random samples shown + required confirmation tick) and
  "Reject these N flagged cards"; each card shows its check result. Approval is still a human action (rule 4).
**Next**
- Founder: `git pull`, `npm run db:load-ncert`, open /admin/cards → look at the sample → tick → approve; reject the
  flagged ones. Then /cards and /cards?pack=repeat should be full.
**Unsure**
- An AI check is not a teacher's; I was strict (about half left out). Lines with no passing card can be re-carded later.

## 2026-10-22 — Reviewed NCERT line links, "Read first" reading order, "Repeat lines" card pack (migration 0015)
**Done**
- Line links v2 `scripts/data/line_links.py`: every line competes (other chapters ×0.8), stem + correct option(s) ×2,
  no distractors, word + character + passage TF-IDF; questions from removed chapters get no link. On 113 hand labels
  (`line_link_gold_sample.json`) exact-line accuracy 71→79% (tuning) and 62→70% (fresh 40).
- **Review without a teacher:** links with margin ≥ 0.18 (~96% right on the labels) kept automatic (385); all 1,240
  others reviewed one by one by Claude (AI), not a teacher → `data/processed/line_link_reviews.json` (by
  `claude-review-2026-10`, null = no NCERT line fits). Final 1,426 links (1,041 reviewed); 786 same as before,
  163 dropped, 76 new. Spot check of 30 random final links: all point at a line holding (part of) the answer.
- Pipeline order is now `ncert_chunks.py → line_links.py → ncert_lines.py → forecast/line_forecast.py`;
  `ncert_lines.py` no longer writes links, it reads them (tiers: 272 gold, 2,234 high; 2,074 draft cards).
- Line-repeat test re-run on the reviewed links: same line asked before 35–45% (those lines 13–16% of NCERT).
  Mix (line 1, paragraph 0.25, section 2; chosen on 2017–21 only) vs section, mean 2022–26:
  5% 21 vs 9 · 10% 30 vs 20 · 25% 52 vs 44 · 50% 75 vs 70.
- `scripts/forecast/line_forecast.py` → `data/processed/line_forecast.jsonl` (model `line-mix-v1`, 2027; top 10% =
  704 lines, 677 asked before). Test `scripts/forecast/test_line_forecast.py`; `scripts/data/test_line_links.py`.
- Migration **0015** (applied to Supabase): `line_forecasts` + `read_first_progress(model, year, budget)` (security
  invoker, own mastery only; anon denied — tested on local Postgres).
- App: `/ncert/first` "Read first" — top 5 / 10 / 25% of NCERT per chapter with mastery colours and honest track
  record; Coverage shows read-first mastery; NCERT hub tile; `/cards?pack=repeat` "Repeat lines" pack (approved cards
  of lines NEET asked before, fading first, then reading rank). Loader loads `line_forecasts`.
**Next**
- Founder: `git pull`, `npm run db:load-ncert` (loads reviewed links, tiers, new draft cards, reading order — the 47
  approved cards keep their status), then approve cards at /admin/cards (gold first) so the repeat pack fills.
**Unsure**
- The reviews are an AI's judgement, not a teacher's; ~1 in 10 may still be a neighbouring line. A teacher pass on
  `line_link_reviews.json` notes would still help. Model version/year are in `src/lib/lines.ts` and the loader.

## 2026-10-21 — Line-repeat test (no app change yet)
**Done**
- `scripts/forecast/line_repeat_test.py` (rolling, years < Y only; tiers recomputed, not read from ncert_lines.jsonl).
  Output `data/processed/backtest/line_repeat_test.csv`.
- Repeats 2022–2026: 36–46% of linked questions tested an NCERT line asked in an earlier year; those lines are only
  14–18% of NCERT words (≈2.6× more questions per word). 80–84% hit a paragraph asked before (56–62% of NCERT).
- Reading-list race, mean 2022–2026, share of questions whose line was in the list (random = budget):
  5%: section 13 · paragraph 15 · line 19 · mix 16 | 10%: 21 · 27 · 32 · 28 | 25%: 45 · 47 · 50 · 51 | 50%: 72 · 76 · 68 · 76.
  Mix weights (line 0.25, paragraph 0.5, section 2) chosen on 2017–2021 only; it beats section at every budget.
- A "repeat lines first, then mix" rule (designed after seeing results) was best on 2022–26 (19/32/54/76) but not on
  2017–21 (18/24/44/70 vs mix 16/25/46/69) → not adopted.
- Hand check of 25 random repeat links: 15 same fact, 6 neighbouring fact, 4 wrong link.
**Next**
- Founder decision: use the mix ranking for NCERT reading order / cards, and a "repeat lines" revision pack.
**Unsure**
- Links are TF-IDF; ~1 in 6 repeat links is wrong, which blurs (does not create) the signal.

## 2026-10-21 — Forecast backtest report 2022–2026 (no migration, no model change)
**Done**
- `scripts/forecast/backtest_report.py`: plain-language rolling backtest of the live model (recency, half-life 8;
  each year predicted from earlier papers only). Output `data/processed/backtest/report_2022_2026.csv`.
- Averages 2022–2026: top-10 chapters held 41% of the paper (random 30%, perfect hindsight 48%); top-40 concepts 45%
  (random 31%, hindsight 69%); "high-probability" (≥70%) topics appeared 78% of the time (47/60); topics under 30%
  still appeared 26% of the time (34/129); questions per chapter off by about 1 on average (75–88% within ±2).
  Reading the top 25% of NCERT by our section ranking covered 43–47% of each paper (random 21–25%).
**Next**
- Concept level has the most room (45% vs 69% hindsight); try line-level signals once more papers are linked.
**Unsure**
- Book-era tags (1988–2006) and section links are automatic; the backtest already includes their errors.

## 2026-10-21 — Ready for Vercel: Seoul region, Gmail SMTP for app emails (no migration)
**Done**
- Found the Supabase project is in `ap-northeast-2` (Seoul), not Mumbai: `vercel.json` region `bom1` → `icn1` so the
  server sits next to the database (several DB calls per page). DEPLOY.md updated.
- `src/lib/email.ts`: new `EMAIL_PROVIDER=smtp` (nodemailer; SMTP_HOST/PORT/USER/PASS) so parent-consent and reminder
  emails work in production with the Gmail app password, before buying a domain for Resend. `console` still refuses
  to run in production.
**Next**
- Founder: create the Vercel project, set env vars, deploy; Supabase redirect URL for the vercel.app address.
**Unsure**
- Gmail sends about 500 emails/day; move to Resend + own domain before more than ~100 active students.

## 2026-10-21 — Smoother navigation + language change shows at once (no migration)
**Done**
- Fix: changing the language in Profile saved it, but the page kept the old language until a manual reload. The save
  action now calls `refresh()` (next/cache), so the page and the menu switch language straight away.
- Student pages moved into the route group `src/app/(student)/` (URLs unchanged). Its `layout.tsx` renders the menu
  once, so it stays on screen while the next page loads instead of vanishing and redrawing on every tap. The test
  player (`/attempts/[id]`) stays outside the group: no menu during a test. `(student)/loading.tsx` + `PageSkeleton`
  show a grey outline of the page instantly (it is part of the prerendered shell), and pages fade in over 180 ms.
- `AppNav`: the tapped item lights up immediately and a thin bar runs along the top until the page arrives; the phone
  top bar (app name + profile) is now sticky and part of the menu; active tab has a pill behind the icon; labels show
  a grey bar (not English) until the student's language is known. Imports of tests/actions now use `@/app/(student)/…`.
**Next**
- Check on a phone: tap between tabs, change language in Profile → whole app should switch on Save.
**Unsure**
- Reduced-motion users see a still bar instead of the moving one (by design).

## 2026-10-21 — UI step 1: menu, home dashboard, Progress page (no migration)
**Done**
- `src/app/AppNav.tsx`: one menu for students — Today · Practice · Mock · Progress · NCERT. Bottom tab bar on phones,
  side bar on laptops (with Profile at the bottom). `Shell nav` turns it on; all student pages use it.
- Today is now the home dashboard: mission card first, then tiles (streak, predicted score range, high-yield NCERT
  lines mastered, this week's mock rank, lines to revise) from `src/lib/agent/dashboard.ts` `getDashboardStats`.
- New `/progress` page: the same tiles + where the next marks are (predictor) + 5 weakest topics with bars + next 3
  plan days, each linking to the detail page (/predict, /coverage, /plan). Added to proxy STUDENT_PATHS.
- Practice (/tests): one clear "Build a test" box instead of a row of links. NCERT (/ncert): hub tiles for
  "Read chapters" (coverage list) and "Revise lines" (cards) above search.
- Signed-in students opening `/` go straight to /today (or /onboarding). Old link rows removed.
- Styles: calmer background, system fonts incl. Devanagari (Nirmala UI / Noto Sans Devanagari), visible keyboard focus,
  reduced-motion respected. Hindi strings added for every new label.
**Next**
- Check on a phone width (Chrome dev tools → device toolbar) and with Hindi selected. Then deploy (docs/DEPLOY.md).
- Full redesign after the pilot, using real student feedback.
**Unsure**
- Dashboard tiles run the predictor query on every Today load (60 days of attempts); fine for a pilot, cache later.

## 2026-10-21 — Weekly all-India mock with rank + score predictor (migration 0014 applied)
**Done**
- Migration 0014: weekly_mocks (one shared mock per India week, Mon–Sun), mock_results (first attempt submitted inside
  the week only), my_mock_rank() (rank, participants, NTA-style percentile = % scoring ≤ you; never other identities),
  mock_histogram() (40-mark buckets, only with 20+ participants). Tested locally (rank 16 of 25 at 40th percentile).
- `src/lib/agent/weeklyMock.ts`: builds the week's 90-question mock (45 + 45, past-paper chapter mix) preferring
  questions not used in the last 6 weekly mocks; created by the morning cron or when a student opens /mock; result
  recorded when the attempt is marked.
- `src/lib/agents/predictor.ts` (pure, 5 tests): predicted Biology score out of 360 as a 90% range — chapter accuracy
  shrunk towards overall (5 pseudo-answers, Laplace overall), weighted by 2027 forecast expected questions per chapter,
  × attempt rate; variance = exam-day luck + uncertainty about each chapter. Needs ≥ 40 answered questions. Lists the
  3 chapters with the most marks to gain (accuracy → 85%).
- Pages: `/mock` (start / continue / report, rank, percentile, distribution, past weeks), `/predict` (range, most
  likely score, basis, where the next marks are). Links from home, today, tests.
- Bug avoided: hiding weekly mocks from the tests list must not hide their time limits (open attempts would have been
  closed at once); durations now come from all visible tests and unknown limits never close an attempt.
- 98 unit tests; typecheck, lint, build pass.

**Next**
- Founder: `git pull`, open /mock and take it; /predict after 40+ answered questions.

**Unsure**
- With few users, rank means little; the page says ranks firm up as more students take it. The predictor is untested
  against real NEET outcomes: compare predictions with actual scores after NEET 2027 and recalibrate.

## 2026-10-21 — NCERT line-level mastery (migration 0013 applied; lines NOT yet loaded)
**Why**: in 2023–2026 only 36–46% of questions came from the exact NCERT line asked before, but 82–84% from the same
~150-word passage and 92–98% from the same section. So we track every line and weight the passages, not just old lines.

**Done**
- `scripts/data/ncert_lines.py` (+ tests): 6,892 lines; tiers gold 273 (asked 2+ times) / high 2,320 (passages that
  gave 80% of questions) / core 1,847 / rest 2,452; 1,513 question → line links; 2,123 fill-the-blank line cards for
  gold + high lines (blank = NEET vocabulary from past options/stems, not everyday English via word frequency, df 2–60;
  no cards for questions / figure-label lines). Needs `wordfreq` (scripts/requirements.txt).
- Migration 0013: ncert_lines, question_lines, line_cards (drafts; students read approved cards without the answer),
  line_mastery, line_coverage(). Loader `npm run db:load-ncert` now also loads lines, links and new cards (keeps review
  decisions).
- `src/lib/lines.ts` (pure, 6 tests): mastered = 2 real correct answers ≥ 3 days apart, wrong resets, fading after 30
  days; coverage per tier / chapter; line priority; forgiving card-answer check.
- Line mastery updated from marked tests (not quick guesses) inside the Coach, once per attempt, and from line cards.
- Pages: `/coverage` (high-yield % meter, tiers, chapters), `/ncert/read/[chapter]` (lines coloured by status, ★ gold),
  `/cards` (10 due cards: gold first, fading/wrong before unseen), `/admin/cards` (tick the bad cards, approve the page).
- Study Agent: within each mission, questions on gold/high lines the student has not mastered come first; reason
  "today's questions cover N high-yield lines you have not mastered". Today page: "Revise N NCERT lines".
- 93 unit tests; typecheck, lint, build pass.

**Next**
- Founder: `git pull`, `npm run db:load-ncert`, approve cards at /admin/cards (gold first), then /coverage and /cards.
- With API funds: generator writes MCQs for high-yield lines that have no past question.

**Unsure**
- Auto line links / card blanks are heuristics; spot-check and reject bad cards. Tier thresholds are first choices.

## 2026-10-21 — Notifications: daily mission reminders + weekly parent report (migration 0012 applied)
**Verified first**: the founder's first mission worked end to end (warm-up, 15 questions, 3 concepts, done 40/60,
mastery updated for 3 concepts, mission_created + mission_done logged).

**Done**
- `src/lib/notify.ts` (pure, 4 tests): HMAC-signed unsubscribe links, weekly summary (missions, tests, accuracy,
  marks %, strongest / weakest topics with real evidence only), mission-reminder and parent-report email text (en/hi).
- `src/lib/agent/notifications.ts`: reminders for today's "ready" missions when `profiles.mission_reminders` is on;
  parent reports for granted consents with `weekly_report` on and the student still a consented minor. Every send
  logged in agent_events and de-duplicated (once a day / once in 6 days). Failures logged, never block the run.
- `/api/agent/daily` now also sends reminders; new `/api/agent/weekly` (Sunday 18:30 IST in vercel.json).
- `/unsubscribe` (public, confirm button so mail scanners can't unsubscribe), profile toggle for mission emails.
- Migration `0012_notifications.sql`. 86 unit tests; typecheck, lint, build pass.

**Next**
- Founder: Resend on own domain before real students (docs/DEPLOY.md step 4); test after deploy.

**Unsure**
- Reminders default ON for the student's own email; review against the privacy notice before launch.

## 2026-10-21 — Coach: quick guesses barely move topic strength
- The founder's test run (89 answers in 4 min) pulled 65 concept strengths down to ~0.28. Now an answer given in
  under 15 s counts 25% (GUESS_WEIGHT) and does not count as an attempt, so the next real answer still moves strength
  fully. It is still labelled "Quick guess" on the report. Test added (82 unit tests).
- The founder's derived strengths were cleared and the attempt's coach_report reset; both are rebuilt with the new rule
  the next time that report is opened. Founder also moved their PC to `main` (old local main kept as `old-local-main`).

## 2026-10-21 — Study Agent: autonomous daily missions (migration 0011 applied)
**Done**
- `src/lib/agents/studyAgent.ts` (pure, 9 tests): observe → decide → act → learn. Warm-up for new students;
  2 focus concepts by forecast × weakness (2-day cooldown unless very weak); up to 5 earlier wrong answers brought
  back (spaced repetition; 3+ = review day); a 90-question mock after 6 missions and then weekly; a shorter day after
  a missed one; strategy tips from the last Coach report. Every decision carries its reasons (shown to the student).
- `src/lib/agent/missions.ts`: builds the mission test from approved, non-disputed questions (fresh first), stores
  `daily_missions`, logs `agent_events`; only for trackable students (DPDP). Marking a mission test completes it.
- Triggers: `/api/agent/daily` (CRON_SECRET; `vercel.json` cron 06:00 IST) and on-demand when the student opens `/today`.
- `/today`: mission, "why this mission", start/continue, score when done, 7-day streak bar. Linked from home and tests.
- Migration `0011_study_agent.sql`: daily_missions, agent_events (students read their own).
- docs/AGENTS_OVERVIEW.md; DEPLOY.md: CRON_SECRET + schedule. 81 unit tests; typecheck, lint, build pass.

**Next**
- Founder: `git pull`, open /today, take the mission. After deploy, set CRON_SECRET in Vercel.
- With API funds: explanation agent, tutor chat with tools, generator gap-filling loop.

**Unsure**
- Rule thresholds (mock every 7 days, 5 retries, 20 questions) are first guesses.

## 2026-10-21 — NCERT data loaded, keys applied, search ranking fixed
**Done**
- Founder merged PR #1 (S8–S15) into main, ran `npm run db:load-ncert` (932 passages, 2,120 links for 1,683
  questions) and `key_status.sql` (53 disputed keys; 2021 q172 = 'B,C'). The one earlier attempt will be re-marked
  with the new keys when its report is next opened.
- With the full books loaded, `search_ncert` ranked "3.4 STIs" above "7.3 AIDS" for an HIV question.
  Migrations 0009 (rank by number of query words matched, then ts_rank) and 0010 (+0.5 per query word in the section
  heading), both applied. 8 of 9 sample queries now give the right section first (old ranking: 3 of 6);
  "double fertilisation" still puts the chapter introduction first and 1.3 second.

**Next**
- Founder: official NTA keys; API funds for generator + explanations; deploy (docs/DEPLOY.md).

## 2026-10-21 — S15 deploy preparation (deploy itself needs the founder's Vercel login)
**Done**
- `next.config.ts`: security headers on every response — CSP (self only; no nonces so partial prerendering keeps
  working), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS (production), no X-Powered-By.
  Checked in headless Chromium: no CSP violations, pages hydrate, client navigation works.
- `/api/health`: 200 when env is configured and the database answers, else 503; no data exposed.
- `public/robots.txt`: only / and /privacy crawlable.
- `docs/DEPLOY.md`: Vercel (bom1) + env vars, domain, Supabase URL config, Resend SMTP, backups, health check.
  PostHog deliberately not added (DPDP: most users are minors); Sentry optional later.
- Pull request S8–S15 → main opened for review.

**Next**
- Founder: review/merge the PR, then follow docs/DEPLOY.md.

## 2026-10-21 — S14 Coach (rule-based; LLM explanations wait for API funds)
**Done**
- `src/lib/agents/coach.ts` (pure, 6 tests): per wrong answer a mistake type — guessing-loss (< 15 s),
  careless (concept already mastered ≥ 0.7), concept-gap (otherwise); blanks in the last quarter of a timed-out
  test = time-pressure. Marks lost per type. Concept mastery: mastery += rate × weight × (target − mastery),
  rate 0.4 → floor 0.1 as evidence grows; blanks/bonus/ungraded/excluded give no evidence. 7-day plan:
  forecast probability (s7-recency-v3, 2027) × (1 − mastery), ≤ 2 concepts per chapter, 2 per day for 6 days,
  day 7 a full mock.
- Runs inside `finishAttempt` only for the call that actually saved the marks; stored in `attempts.coach_report`;
  `concept_mastery` is updated once per attempt (re-marking after key changes re-diagnoses but does not count twice).
  Reports marked before S14 get a Coach report when first opened. Coach failures never block marking.
- Report card: "Why you lost marks" (count, marks lost and advice per type) + a mistake label on each question.
- `/plan`: 7-day plan (NCERT search + "practice this chapter" links, the builder opens with the chapter ticked) and
  the 10 weakest concepts with strength bars. "High-probability topic" label for probability ≥ 0.7 (rule 9).
- No migration needed (attempts.coach_report and concept_mastery existed). 72 unit tests; typecheck, lint, build pass.

**Next**
- With API funds: cached LLM explanations per question (S14 part 2), first generator batch (S13).
- S15 deploy.

**Unsure**
- Thresholds (15 s guess, 0.7 mastery, learning rates) are first guesses; tune once real student data exists.

## 2026-10-21 — S13 Generator + review screen (migration 0008 applied; not yet run with a real model)
**Done**
- `src/lib/agents/generator.ts`: Claude (via `llm.ts`) writes 1–5 original MCQs from ONE NCERT passage
  (styles: direct, statement-based, assertion–reason; easy/medium/hard). Prompt version `gen-v1`.
  Hard checks (draft dropped, reason shown): JSON shape, 4 distinct options, answer A–D, no "all/none of the above",
  `evidence` copied word for word from the passage, not a near-copy (≥ 60% word overlap) of any question in the chapter.
  Soft checks (warning for the reviewer): an independent second call (temperature 0) answers each draft without the
  key; disagreement is flagged; correct option's words missing from the evidence. 7 tests with a fake model.
- Migration `0008_question_generation.sql`: `question_generation` (passage, model, prompt version, evidence, checks,
  tokens, reviewer, decision) — service role only; `question_chunks.linked_by` += 'generator'.
- `/admin/generate`: pick an NCERT section (2027 high-probability sections listed first), style, difficulty, count;
  the generator uses the section's least-used passage. Drafts saved as `status = 'draft'`, `needs_review = true`.
- `/admin/review`: each draft with key highlighted, warnings, explanation and the NCERT passage with the evidence
  marked; set the correct option, Approve / Reject with a note. Approved → `approved` (enters students' built tests,
  report shows its source passage). Admins = `ADMIN_EMAILS` in `.env.local`; anyone else gets 404.
- 66 unit tests; typecheck, lint, build pass.

**Next**
- Founder: add `ANTHROPIC_API_KEY`, `LLM_MODEL` (e.g. claude-sonnet-5-5) and `ADMIN_EMAILS` to `.env.local`
  (set a monthly spend limit in the Anthropic console); generate a first batch and review it.
- S14 Coach.

**Unsure**
- Generated questions are English only; Hindi translation would need its own review.
- No per-day generation cap yet (admin-only, so low risk); token use is recorded per question.

## 2026-10-21 — S12 NCERT search (migration 0007 applied; passages NOT yet loaded)
**Done**
- `scripts/data/ncert_chunks.py`: the 379 NCERT Biology sections → 932 passages (whole sentences, ~150 words,
  never across sections) and question → passage links: 1,683 of 1,891 approved questions linked (the rest are from
  removed chapters / concepts). Deterministic TF-IDF within the question's chapter + small bonus for its mapped
  section; uses the correct option's text unless the key is disputed. Spot-checked: AIDS → 7.3 AIDS, Protista →
  2.2, S phase → 10.1.1. Weak links (score < 0.12, ~9%) show only the section, not the passage.
  Tests: `scripts/data/test_ncert_chunks.py`.
- Migration `0007_ncert_search.sql`: `ncert_chunks` gets text ids, section, order, heading, full-text index
  (heading weighted); new `question_chunks` (auto / human links); `search_ncert(query, chapter, limit)` any-word
  full-text search (tested locally: HIV/AIDS → 7.3, DNA replication → 10.1.1). Embeddings (bge-m3) left for later:
  huggingface.co is not reachable from the build workspace; full-text search needs no model.
- Report card: under each question, "Read in NCERT · chapter · section" with the passage (open for wrong/skipped).
- `/ncert`: search page with chapter filter and highlighted matches; linked from Practice tests and the report.
- Loader `npm run db:load-ncert` (`scripts/db/load_ncert.mjs`): upserts passages and replaces automatic links using
  the service-role key in `.env.local` (the ~850 KB of text is too large to send through MCP).

**Next**
- Founder: `git pull`, `npm run db:load-ncert`, then open a report card and /ncert.
- S13 Generator + review screen.

**Unsure**
- NCERT text is English only; Hindi students see English passages until the Hindi books are added.

## 2026-10-21 — Answer-key check + S11 test builder + Section B
**Done — answer keys (rule 5)**
- Migration `0006_answer_key_status.sql` (applied): `questions.key_status` official / published / disputed,
  `key_note`; `answer` may hold several options ('B,C') when the official key accepts more than one.
- Marker: any accepted option of a multi-option key is correct; `disputed` keys are not counted (shown as
  "not counted" on the report). `MARKER_VERSION` s10-v2.
- `scripts/data/cross_check_keys.py`: our keys vs the MTG 1988–2020 book (mapped by option text):
  1,089 agree, 26 disagree, 107 could not be aligned. Output `data/processed/keys/mtg_crosscheck.csv`.
- `scripts/data/key_status.py` → `supabase/data/key_status.sql`: 53 disputed keys (26 disagreements + keys we settled
  by our own reasoning in review) + 2021 q172 = 'B,C'. **NOT yet applied** (MCP run cancelled) — founder pastes it.
- `scripts/data/official_keys.py`: compares with an official NTA/CBSE final key (`data/raw/keys/<paper_id>.csv|txt`)
  and writes `supabase/data/official_keys_<paper_id>.sql` (official key wins, key_status = 'official').
  Waiting for the official PDFs. Tests: `scripts/data/test_answer_keys.py`.

**Done — S11**
- Section B rule in config (`BIOLOGY_PYQ_SECTION_B_PATTERN`, `optionalGroups`) and in the Marker: only the first 10
  attempted of the 15 are evaluated; the rest are `excluded` (no marks, no max marks). Player shows a Section B note
  with a live count. 2021–2024 papers added as tests (21 past-paper tests, 1,989 questions).
- Test builder (`src/lib/agents/testBuilder.ts`, pure + tests): full Biology mock (45 + 45, chapters in past-paper
  proportion) or chapter test (10–45 questions from chosen chapters). Fresh questions first; disputed keys and
  out-of-syllabus chapters left out. `/tests/new`; built tests listed under "Your tests"; 20 builds/day limit.
- 55 unit tests; typecheck, lint, build pass.

**Next**
- Founder: paste `supabase/data/key_status.sql`; download official final keys (NTA 2019–2026, CBSE where available).
- Merge the S8–S11 branch into main after an end-to-end check.
- S12 NCERT retrieval.

**Unsure**
- Options are not shuffled in built tests (keys are tied to labels).
- Mocks follow past-paper chapter frequency, not yet the 2027 forecast or the student's weak chapters (S14).

## 2026-10-21 — S10 Submit + marking + report card (code done; needs a real test by the founder)
**Done**
- Submit (and time-up auto-close) now runs the deterministic Marker (`markTest`, +4 / −1 / 0 from
  `neetPattern.ts`) on the server and stores `score`, `max_score` and the full `result` (+ `markerVersion`,
  `markedAt`) on the attempt. Answer keys are read with the service role only, scoped to the student's own
  attempt. Idempotent; attempts closed before S10 get marked the first time their report is opened.
- `/attempts/[id]/report`: score out of max, correct / wrong / not answered, accuracy, answered %, time,
  "negative marking cost you N marks", marks still to win, Botany vs Zoology, **NCERT sections to revise first**
  (from `question_sections`, wrong before skipped), chapters weakest first, question-by-question review
  (your answer vs key, time, chapter + NCERT section), retake button. English + Hindi.
- `src/lib/report.ts` pure helpers + `report.test.ts` (45 unit tests in total). The S9 `/done` page is gone; links
  point at the report. No migration needed (attempts.score/result already existed and students can't write them).
- SESSIONS: S8, S9 ticked.

**Next**
- Founder: submit one test and check the report card numbers.
- Merge `s8-auth-profiles-consent` / `s9-test-player` into main once happy.
- S11: test builder (chapter tests, 90-question mocks, 2021–2024 Section B rule in the Marker).

**Unsure**
- All 1,591 keys in the shared tests come from published (mostly coaching / unofficial) solutions, 2 are
  "Reviewed: corrected" by reasoning. Rule 5 wants official keys; the report says keys are not all verified.
  Founder decision still open: check against NTA/CBSE keys, or set unverifiable keys to null (they'd show as "not counted").
- Concept mastery (`concept_mastery`) is not updated yet; that's the Coach (S14).

## 2026-10-21 — Sign-in fix: link-first email login
**Done**
- Supabase's default email (template not editable on the free plan without custom SMTP) contains only a sign-in
  link, no code — the founder could not sign in. Login now says "Email me a sign-in link" and tells the student to
  open it in the same browser; the number-code box is kept behind "Did the email give you a code instead?".
- Codes of 6–10 digits accepted (Supabase's OTP length is a project setting).
- `src/proxy.ts`: if Supabase falls back to the Site URL (`/?code=…`) because the redirect URL isn't allow-listed,
  forward it to `/auth/confirm` so sign-in still completes. Clearer error for expired / other-browser links.

**Next**
- Supabase's built-in email sends only 2 emails/hour (all later requests got 429). Login now says so
  (`errRateLimit`) instead of "wait a minute". Real fix: custom SMTP (Gmail app password for testing, Resend +
  own domain for launch); custom SMTP also unlocks editing the email template to include a code.
- Founder: Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000`, Redirect URLs
  `http://localhost:3000/**`. Then sign in and take a test.

## 2026-10-21 — S9 test player (code done; migration 0005 + seed applied and verified)
**Done**
- `/tests`: one shared practice test per past Biology paper (approved questions only, paper order, 1 min per
  question). Start / Resume / View. Under-18s without parental consent see a notice and cannot start.
- `/attempts/[id]`: NTA-style player — Botany/Zoology tabs, question palette with the five NTA states,
  Save & next, Mark for review & next, Clear, Previous, server-synced countdown (auto-submit at 0),
  OMR-sheet mode (whole booklet + bubbles), Hindi text where available, diagrams, submit confirmation with counts.
  Answers are queued and saved every 2 s (latest choice wins, time per question summed, retry when offline);
  submit waits for the last save.
- `/attempts/[id]/done`: answered / marked / skipped / not visited. Marks come in S10.
- Migration `0005_test_player.sql`: students can no longer select `answer` / explanations from `questions`;
  `responses.marked_for_review`; server sets `answered_at`; one open attempt per test; students cannot set
  their own `started_at`; answers accepted only for questions of the test and only until
  start + duration + 2 min (`attempt_accepts`). Submitting is server-only (service role).
- `supabase/data/past_paper_tests.sql`: idempotent seed for the 17 qualifying papers (2005, 2007–2020, 2025, 2026).
- Pattern `biology-pyq` in `neetPattern.ts`; pure helpers in `src/lib/player.ts` (40 unit tests pass in total).
  `supabase/tests/rls_test.sql` (0003–0005 + seed): 42 PASS on local Postgres 16.
- typecheck, lint, build pass; signed-out /tests and /attempts/* redirect to /login.

**Next**
- Applied by the founder in the SQL Editor; verified: 17 tests, 1,591 test questions, students cannot select
  `answer` / explanations, cannot set `started_at`. Advisor warnings for `attempt_accepts` / `can_track` are
  expected (RLS needs them; they only answer about the caller's own rows).
- Founder: take one test end to end.
- S10: mark on submit with `marker.ts` + report card.
- S11: test builder, incl. 2021–2024 papers with Section B.

**Unsure**
- 1 min per question for paper tests is a choice, not an NTA rule (NEET 2026 gives 180 min for 180 questions).
- Time per question is counted only in question mode; OMR mode doesn't track it.

## 2026-10-21 — S8 sign-in, student profiles, parental consent (code done; migrations 0003 + 0004 applied)
**Done**
- Sign-in: Supabase email OTP — 6-digit code typed in the app, or the link in the same email (`/auth/confirm`
  handles `token_hash` and PKCE `code`). `@supabase/ssr` session cookies, refreshed in `src/proxy.ts` (Next 16
  renamed middleware → proxy). Signed-out visitors to /profile, /onboarding → /login. No open redirects (`safeNextPath`).
- Onboarding (once): first name (optional), language en/hi, class, target NEET year, age group (18+ / under 18),
  privacy notice tick. Under 18 → parent/guardian email (must differ from the student's) → consent email.
- Parent page `/consent/[token]` (no login): what we store and why, declaration "I am the parent/guardian and 18+",
  Agree / Do not agree, and Withdraw later from the same link. Bilingual; email has both languages.
- Profile: edit details, consent status, re-send link (max 3 emails / 24 h, older links superseded), sign out,
  delete account (deletes the auth user; profile, consents, attempts, answers cascade). Draft privacy notice `/privacy`.
- Migration `0003_auth_profiles_consent.sql`:
  students can no longer write `is_minor` after onboarding or `parental_consent_at` ever (column grants — the 0001
  "own profile" policy allowed both); `parental_consents` (token stored only as SHA-256; service-role writes only);
  `decide_parental_consent()` (atomic, refuses expired/decided links); `can_track()` gate on attempts and responses:
  no tests or answers stored for an under-18 until a parent consents, enforced in the database.
  `supabase/tests/0003_consent_rls_test.sql`: 22 scenarios pass on local Postgres (all denials are 42501, not errors).
- `src/lib/auth/dal.ts` (verified `getUser`), Cache Components rules followed (session reads inside `<Suspense>`),
  10 s timeout on every Supabase call, bilingual error pages. 15 new unit tests (31 total). Lint, typecheck, build pass.
  Smoke-tested in headless Chromium with an unreachable Supabase: pages render, redirects work, errors are friendly.

- 0003 applied by the founder in the Supabase SQL editor; verified (table, functions, policies, column grants).
- Migration `0004_harden_functions.sql` (applied, verified): Supabase security advisor showed `can_track(uid)` answered
  for ANY uid via /rest/v1/rpc → now only for the caller's own id; `set_updated_at` gets a fixed search_path.
  Remaining advisor notes are intended: `can_track` must stay executable (used by RLS policies); `papers`,
  `question_concepts`, `ncert_chunks` have no student policy (server-only for now); `vector` in public (pre-existing).
  RLS test now 25 scenarios, all pass.

**Next**
- Founder, Supabase dashboard → Authentication: Site URL + Redirect URL `…/auth/confirm`; email template "Magic Link"
  must include `{{ .Token }}` (the 6-digit code); custom SMTP (e.g. Resend) before real users — the built-in sender is
  heavily rate-limited. Fill `.env.local` (URL, anon key, service-role key, APP_URL, EMAIL_* , grievance email).
- End-to-end test with real accounts (adult, minor → parent agrees → withdraws), then tick S8. Then S9 test player.

**Unsure**
- DPDP Rules 2025, Rule 10 (in force ~May 2027) requires *verifiable* parental consent — identity and age of the
  parent (e.g. DigiLocker token). Today we record `email_declaration`; a student could type their own second
  address. Add DigiLocker (or similar) before May 2027; get the privacy notice and flow reviewed by a lawyer.
- Age is self-declared; a minor can tick "18 or older". Changing `is_minor` later needs a support/admin path.
- With Supabase unreachable, sending a code fails after ~30 s (library retries) — acceptable for an outage.

## 2026-10-21 — NEET 2026 syllabus check, NCERT sections, section-level study plan
**Done**
- Founder uploaded the NMC NEET UG 2026 syllabus and the rationalised NCERT Biology books (2026-27 reprint, 19 + 13 chapters).
  Syllabus Biology = exactly our 32 current chapters (the 6 removed chapters stay removed).
- Inside current chapters, 6 sub-topics have no NCERT text and are not in the syllabus → `REMOVED_CONCEPTS` in
  `ncert_bio_concepts.py`; `concepts.in_current_syllabus = false` in DB: taxonomical aids, secondary growth,
  cockroach/earthworm, photoperiodism/vernalisation, sense organs, succession/nutrient cycles.
  (v2 forecast was giving cockroach and secondary growth ~57% — fixed.) Concept forecast `s7-recency-v3` (120 concepts).
- `scripts/data/ncert_sections.py`: 387 numbered NCERT sections (379 with ≥ 30 words, 133k words), Summary/Exercises dropped.
- `scripts/data/map_questions_to_sections.py`: 3,461 of 4,065 PYQs (1988–2026) mapped to a section (TF-IDF + concept
  keywords, inside the tagged chapter); hand check of 30: ~72% exact, most misses are a neighbouring section.
  The rest are removed chapters/sub-topics.
- `scripts/forecast/section_forecast.py`: rank sections by expected questions per 1,000 words (recency half-life 8).
  Rolling backtest 2021–2026, share of the paper covered when reading the top X% of NCERT words:
  10% → 22% (random 9%) · 25% → 44% (23%) · 50% → 69% (46%) · 75% → 85% (69%) · ceiling 92% (8% removed topics).
  Better than chapter-level ranking and random in every one of the 6 years; insensitive to half-life (4–16).
- Migration `0002_ncert_sections.sql` (tested on local Postgres incl. RLS, applied to Supabase): `ncert_sections`,
  `question_sections`, `section_forecasts`. Loaded: 379 sections, 1,656 question→section links (DB questions),
  `sec-recency-v1` 2027 study plan (379 rows). All DB checksums match local.
- `src/lib/agents/forecaster.ts`: `getStudyPlan()` + `toStudyPlan()` (word budget, subject filter); 3 new tests.

**Next**
- Founder: spot-check `study_plan_2027.csv` (top 30) and a sample of question→section links.
- A "study plan" screen: "read these sections first — in past papers they gave the most questions per page".
- Load NCERT section text into `ncert_chunks` (needs an embeddings provider) for the Generator/Coach.

**Unsure**
- Section links are automatic (`mapped_by = 'auto'`); errors blur the ranking a little but the backtest already includes them.
- Sections with no past question get probability 0 → show as "rarely asked", never "skip".
- The syllabus lists families Malvaceae/Cruciferae/Leguminosae/Compositae/Gramineae while NCERT describes
  Fabaceae/Solanaceae/Liliaceae; 2026 asked Solanaceae. Kept the NCERT families.

## 2026-10-20 — 1988–2020 chapterwise book added to forecasting history; forecast v2
**Done**
- Founder uploaded the MTG "Chapterwise Topicwise Solutions Biology" PDF (440 pages, 1988–2020).
  `scripts/data/extract_chapterwise_book.py` extracts 3,404 questions with stem, options, year labels and the book's
  topic heading (16 have no readable year label and are skipped). The book's Hints & Explanations are NOT extracted.
- Checked against our hand-tagged 2007–2020 papers: the book contains 94% of our questions (1,238 / 1,320, gaps
  spread evenly over chapters); chapter agrees with our hand tag for 92%.
- `scripts/data/book_to_tags.py`: concept = topic-heading prior (learned from the matched questions) + keyword score.
  Leave-one-year-out agreement with hand tags: 82% (89% when the chapter agrees). Rows marked `source: book-auto`.
- New history: 1988–2006 (1,692 rows → `biology_tags_book_1988_2006.jsonl`) and extra papers not in the DB
  (Mains 2010–12, Karnataka 2013, AIPMT 2015 cancelled, NEET-II 2016, Odisha 2019: 474 rows →
  `biology_tags_book_extra_papers.jsonl`). 2007–2020 main papers are not double-counted.
- S7 now tunes the recency half-life on 2016–2020 (was fixed at 12). Same models, same rule. On the unchanged
  test years: calibrated concept Brier 2021–25 0.223 → 0.219, holdout 2026 0.219 → 0.211; top-40-concept coverage
  2021–25 42% → 45%; top-10-chapter coverage 2026 42% → 44%. Recency (half-life 8) still wins.
- `forecasts`: added `s7-recency-v2`, target 2027, 126 rows (v1 kept). DB checksum matches local.
- Tests: `scripts/data/test_book_to_tags.py` (new); all Python and npm checks pass.

**Next**
- Decide whether the 1988–2006 question text goes into `questions` (see Unsure); not needed for forecasting.
- NCERT textbooks → paragraph-level topics (the remaining room at concept level).

**Unsure**
- The book is a publisher compilation. Only the exam questions, year labels and topic grouping were used. Its answer
  key is not official (rule 5), so any 1988–2006 question shown to students would need `answer = null` + review.
- Book-derived tags are automatic (82% agreement), not hand-checked.

## 2026-10-20 — S7 better models; NEET 2027 forecast written to `forecasts`
**Done**
- `scripts/forecast/s7_models.py` on the S6 harness. Candidates: hierarchical shrinkage (concept ← chapter),
  hazard (Poisson GLM with "years since asked"), LightGBM (Poisson), ensemble; isotonic calibration fitted only on
  earlier years. Settings and winner chosen on 2016–2020 only (rule fixed in advance: lowest calibrated concept
  Brier, ties < 0.002 go to the simpler model).
- Result: **no candidate beat the recency baseline.** Calibrated concept Brier (lower is better):
  validation recency 0.233 · hier 0.234 · ensemble 0.235 · hazard 0.239 · lgbm 0.242;
  test 2021–25 recency 0.221 · hazard 0.220 · hier/ensemble 0.222 · lgbm 0.229;
  holdout 2026 recency 0.213 · hazard/hier 0.219 · ensemble 0.220 · lgbm 0.224. LightGBM overfits ~19 papers.
- Tagged the 2026 re-exam paper (90 Q; `data/processed/biology_tags_2026.jsonl`; Q176 is a printed duplicate of Q163,
  not counted). Used as an untouched holdout, then as training data.
- `forecasts`: 126 rows, `model_version = 's7-recency-v1'`, `target_year = 2027` (probability of ≥1 question +
  expected questions out of 90). DB checksums match local for 2026 tags and forecasts.
- `src/lib/agents/forecaster.ts`: `getForecast()` reads the latest model version for a year, joins concept + chapter
  names, filters by subject, sorts. 3 new Vitest tests. `lightgbm` added to `scripts/requirements.txt`.
- Tests: `scripts/forecast/test_s7_models.py` (no leakage in features or calibration, winner rule), all others pass.

**Next**
- Founder: check the 2026 tags with the 10% spot-check.
- Re-run `s7_models.py` after each new paper (NEET 2027) and write a new `model_version`.
- S8 Auth + profiles; a "high-probability topics" screen can use `getForecast()` once sign-in exists.

**Unsure**
- Isotonic calibration gives step-shaped probabilities (many concepts share e.g. 62%). Rank by expected questions in the UI.
- The 2026 paper in the DB is the re-exam set; if there was also a main 2026 paper, add and tag it before the next run.
- Forecasts are readable by signed-in users only (RLS); `getForecast()` has not been run against the live API from here.

## 2026-10-20 — S6 backtest harness + frequency baseline
**Done**
- `scripts/data/backtest_frequency.py`: rolling backtest. For each test year 2021–2025 the model sees only earlier papers.
  Models: uniform (chance), last_year, freq_07_20 (frozen 2007–2020), freq_all, recency (exponential weights, half-life
  picked on 2016–2020 only → 12 years). Removed-syllabus chapters are never predicted.
- Metrics: recall@K (chapters K=5/10/15, concepts K=20/40), perfect-hindsight ceiling, Brier on "≥1 question", MAE, calibration.
- Results (mean over 2021–2025), recency model vs chance vs ceiling:
  chapters top-10 cover 40% of questions (chance 29%, ceiling 48%); concepts top-40 cover 44% (chance 30%, ceiling 70%).
  Concept probabilities are well calibrated (predicted 30/50/68/85% → observed 33/47/67/88%).
  Frozen 2007–2020 model is weaker (35% / 38%), so keep re-fitting every year. 6.8% of 2021–2025 questions came from removed chapters.
- Outputs in `data/processed/backtest/` (by-year, summary, calibration, 2026 forecast for chapters + concepts).
- Tests: `scripts/data/test_backtest_frequency.py` (no leakage, renormalisation, metrics).

**Next**
- Show forecasts as a study-priority list with probabilities ("high-probability topics"), never as "skip the rest".
- S7: better models (hierarchical / hazard / LightGBM) must beat recency on this harness before replacing it; then write to `forecasts`.

**Unsure**
- Only 5 test years; differences between frequency variants (±2 points) are within noise.
- Tags are unverified (`verified = false`); spot-check could shift concept numbers slightly.

## 2026-10-20 — S2 finished, S4 concept map, S5 tagging (Biology PYQs 2007–2025)
**Done**
- 1,810 Biology PYQs (2007–2025, 19 papers) in Supabase. 2023–2025 came from scanned PDFs (OCR + checked against page images).
- Review queue cleared: 47 figure questions now have a cropped image in `public/diagrams/<id>.png` (`diagram_path`);
  11 questions set to `rejected` (no correct option, two correct options, missing figure/table, duplicate) — kept for trends.
- S4: `scripts/data/ncert_bio_concepts.py` — 38 chapters (32 current rationalised NCERT + 6 removed, flagged
  `in_current_syllabus = false`) and 141 concepts. Loaded into `chapters` / `concepts`.
- S5: every one of the 1,810 PYQs hand-tagged to a main concept (+ optional secondary). Tag sources in
  `data/processed/tags/YEAR.txt` → `scripts/data/expand_tags.py` → `tag_concepts.py` → `tags_to_sql.py`.
  `questions.chapter_id` and `question_concepts` (1,880 rows, `tagged_by = 'llm'`, `verified = false`) loaded; DB checksum matches local.
- Outputs: `data/processed/chapter_trends_2007_2025.csv`, `data/processed/tag_spotcheck_10pct.csv` (181 questions).
- Tests: `scripts/data/test_tag_concepts.py` (new) and `test_questions_to_sql.py` pass.

**Next**
- Founder: approve the concept map; spot-check the 10% tag sample (S5 acceptance).
- S6: backtest harness + frequency baseline on chapter/concept counts.

**Unsure**
- 32 answer keys were corrected by NCERT reasoning where the coaching source key looked wrong (see
  `review_decisions_2007_2025.csv`). CLAUDE.md rule 5 says keys must come from official keys — these should be
  checked against NTA/CBSE final keys, or moved back to `draft`.
- `diagram_path` files live in `public/diagrams/` for now; the schema comment says Supabase Storage.

## 2026-10-20 — Renamed project to InfiniteMind AI (infinitmind-ai)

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

## 2026-11-03 — Photo doubts: multiple-choice theory judged against NCERT; organic structures checked by code
- `src/lib/agents/optionJudge.ts`: a photographed theory question with options (statements, "which is NOT correct", match the
  column, "A and C only") is no longer answered in free text. The model judges each statement true / false / unknown using
  numbered NCERT passages and must cite them (a verdict without a valid citation counts as unknown) and says which statements
  each option contains. CODE picks the option only when exactly one option fits what NCERT proved; otherwise the screen shows
  the evidence and names no option. Assertion-reason and "how many" questions are skipped (normal NCERT explanation). Screen:
  `PhotoBox` "judged" card, EN/HI keys `photoAnswerNcert`, `photoNoPick`, `photoV*`, `photoJudgeNote`.
- `src/lib/agents/smiles.ts`: the vision model also writes each drawn organic structure as SMILES; code parses it (rejects
  impossible valences), computes formula, sigma/pi bonds, sp/sp2/sp3 carbons, rings, degree of unsaturation, and writes one
  "Structure read as SMILES …" line into the question on the check screen, so the student can see a misread before solving.
  Not covered: chirality / stereo counts, isomer counting, reaction products.
- Not live-tested against a real model or the passage database in this session (stub-model tests only). Next: try a few
  statement and structure photos on the Ask page; if the judge says "unknown" too often, raise `JUDGE_SOURCES`.
- 2026-11-03 (later): NCERT judge now retrieves 10 passages (was 8). `smiles.ts` also counts chiral carbons (sp3 C with four
  different substituents, compared 7 bonds deep; meso forms still count their centres). Photo reading prompt asks for full
  graph details (axes, units, scale, point coordinates) and sets unreadable when a value is uncertain. Isomer counting not built.
- 2026-11-03 (isomers): `src/lib/agents/isomers.ts` counts structural isomers of a molecular formula by code (C, H, N, O, S,
  halogens; up to 7 non-H atoms) by generating every valid connected molecular graph and merging duplicates. Checked: alkanes
  1,1,1,2,3,5,9; C4H8 = 5; C5H10 = 10; C4H10O = 7; C3H9N = 4. When a photographed question mentions "isomer" and a formula, one line
  with the count is written into the question on the check screen. Connectivity only (rings, enols, ethers included; E/Z and
  optical not separated). `smiles.ts` also counts cis-trans double bonds and gives an upper bound 2^(chiral+E/Z) for stereoisomers.

## 2026-11-03 — "Read this much for ~90%" line on the read-first page (no model change, no migration)
- Ran `line_repeat_test.py` with budgets extended to 90% (all subjects, mix+book, test years 2022–2026, tuned on 2017–2021
  only): the first 75% of NCERT in reading order held Physics 92%, Chemistry 91%, Biology 91% of linked questions (random 75%).
  Full table: 50% → 75/84/74; 60% → 83/86/80; 70% → 88/90/85 (Bio/Phy/Chem).
- `READ_FOR_NINETY` in `src/lib/lines.ts`; one EN/HI line (`readFirstNinety`) on `/ncert/first`. Wording keeps rule 9.
- Unsure: counts only questions linked to an NCERT line (~80 per year); removed topics and weak links are left out.

## 2026-11-03 — Lesson mode (teaching module), migration 0037
**Done**
- `src/lib/agents/lesson.ts` (+ tests): one lesson per NCERT section: 3–6 key ideas, a worked example, the NEET trap, a
  3-question check. Written only from numbered sources (the section's NCERT passages + up to 2 OpenStax/Exemplar passages
  picked by shared words, credited). Code checks: every point cites a valid source, at least one NCERT; the worked
  example's calc is recomputed; check questions need 4 distinct options and numerical keys are recomputed
  (`strictGate.numericProblem`). Model checks (only after the code checks pass): blind solver must agree with every key,
  strict checker (`verifyQuestions`), NEET-level comparison with 3 real past questions (`checkLevel`), fact check of every
  point against the passage it cites. One rewrite with the failed checks; otherwise it stays draft. Writer prompt sees the
  3 real NEET questions to aim at their level.
- Migration 0037 (applied, locked): `lessons` (RLS: approved, not withdrawn only), `lesson_reports`, `report_lesson()`
  (2 reports withdraw), `erase_student_activity` also clears lesson reports.
- `/ncert/lesson/[sectionId]`: the lesson with citation links, sources (NCERT excerpt mode respected, OpenStax credit and
  link), the 3-question check marked in the browser by `src/lib/lessonMark.ts` (plain code, nothing saved), report button.
  Chapter reader shows a "Lesson" badge on sections that have one. EN/HI labels; lesson text English only for now.
- `npm run lessons:generate -- --chapter <id> [--section <id>] [--dry]` (needs `.env.local` with the Supabase service key
  and the LLM env); `--in/--out` file mode for runs without the database (merges with earlier output).
- Sample on Ecosystem (bio12-ch12), Gemini 3.5 Flash-Lite, first prompt: 1 of 5 sections passed every check; the others
  were held back for check questions "below NEET level", one unsupported point, one broken reply. Prompt then tightened
  (real questions shown to the writer, NEET formats required, one rewrite). Re-run stopped by the free Gemini quota (429);
  nothing loaded into `lessons` yet.

**Next**
- Founder: run `npm run lessons:generate -- --chapter bio12-ch12` once the quota resets or with a paid key; check
  `/ncert/lesson/bio12-ch12-s12.4`. Then a whole subject. Hindi lessons; "Today: lesson → check → practice" in the course.

**Unsure**
- Flash-Lite may rarely reach the strict bar; a stronger writer model (LLM_MODEL) will pass far more lessons.
- 2026-11-03 (selling point): the "read 75% of NCERT, meet ~9 in 10 questions" claim is now the second block of the public home
  page (dark band, per-subject numbers from `READ_FOR_NINETY`, method line, "not questions that will come" wording) and is
  mentioned in the weekly-mock feature text. Home page copy is English only, as before.
- 2026-11-03 (wording): home band reworded as a teaser without naming NCERT ("Read it our way. Meet 9 in 10 NEET questions
  sooner", "the order is inside the app"); sign-up page shows one hint line (`signupHint`); Today page has a "Read it our
  way" card with the per-subject numbers linking to /ncert/first (`ourWay*`, EN/HI). Method line and rule-9 wording kept.
- 2026-11-03 (legal safety for the claim): Terms gain three sections: how the "9 in 10" figure was measured (past result,
  basis and limits stated), no guarantee of marks/rank/seat (consumer-law rights kept), not affiliated with NTA, NCERT, CBSE
  or OpenStax. Home band footnote says "past result, not a promise", "not affiliated with NTA" and links to the terms;
  sign-up hint and Today card carry a one-line basis note. Founder: have the lawyer read these lines too (CCPA guidelines on
  coaching-sector advertising: no guaranteed results, basis of any claim disclosed).
- 2026-11-03 (naming): the NCERT tab is now "AI Read" (AI पढ़ाई; briefly "Smart Read") and its hub page carries that title; /ncert/first is
  the "AI reading plan" (AI पढ़ाई योजना). Its texts say "the plan" / "your textbooks" instead of NCERT. NCERT stays named where
  it is a source credit (citations, chapter source link, extract note) and in the terms. URLs unchanged.
- 2026-11-03 (naming): "Read it our way" is now "Read the AI way" (home band, Today card).
- 2026-11-03 (AI Read search): search box is now an "AI search" card: own heading and help in plain words (no NCERT name), search icon, example placeholder, mobile search key, chapter picker under the box, 3 tap-to-try examples, clearer no-results tip. EN/HI.

## 2026-11-03 — Guided questions (Socratic) for tough NEET questions
- `socratic.ts`: a question with 2+ numbers or over 300 characters is "tough": main model (`budgetedLLM("socratic-hard")`)
  instead of the fast one, 8 passages (was 5), 10 student turns (was 6), first message up to 1,500 characters.
- Numerical questions: every worked-out number must come with a `CALC: expression = value` line; code evaluates it
  (safeMath), it must match within 1% and use only numbers from the question or the conversation (`unknownNumbers`).
  The line is shown as "✓ expression = value". A failed check, or a final numerical answer with no check, is not shown
  ("socUnverified"; the student's message is not used up on screen). Given values may be used even if the passages do not
  state them; formulas and ideas still must come from the passages.
- Photo doubts: "Guide me step by step instead" on the check screen opens the guided tutor with the checked question and
  options (text only; the photo is not reused).
- Tests: 4 new (detection, limits, CALC checks, model/passages choice).
- Unsure: each tough turn uses the main model and one doubt from the daily allowance; watch token use.

## 2026-11-03 — Doubts can use "Beyond NCERT" passages (OpenStax), migration 0038
- Migration 0038 (applied, locked): `depth_passages.fts` + GIN index, `search_depth(query, limit)` (service role; a passage
  must share ≥ 3 distinct search words with the query).
- `grounded.ts`: `addDepthSources` (up to 3 after the NCERT ones, numbered on), `SOURCES_RULE` (prefer NCERT, use Beyond
  NCERT only for gaps, follow NCERT where they differ), passages labelled NCERT / Beyond NCERT for the model.
- `tutor.gatherSources` used by the doubt tutor, the guided (Socratic) tutor and the photo option judge; server passes
  `retrieveDepth: depthSearch(db)`. A doubt NCERT does not cover can now be answered from OpenStax alone; citations are
  checked as before. Source cards show "Beyond NCERT", the OpenStax credit line and a link (rule 6).
- Only OpenStax is loaded (3,986 passages); NCERT Exemplar is in the bank as questions, not passages. No general web or
  model knowledge is used: still nothing is answered without a citable source.

## 2026-11-04 — Photo doubts: symbol answers (F/2, 3F/8) no longer "could not verify"
- Bug: options like `\frac{3F}{8}` were read by their first digit (3F/8 → 3, F/2 → 2), so a correct ratio (0.375)
  matched no option and the answer was hidden. New `src/lib/agents/symbolic.ts`: LaTeX → plain text (the student now
  sees `3F/8`, not `\frac{3F}{8}`), and options that are multiples of one symbol from the question get their
  coefficient by code (symbol = 1). The solver is told to give the ratio; small whole numbers are allowed in the steps
  only for these symbol questions. Symbol questions take the calculation path even if the reader labelled them theory.
  An option is picked only when exactly one matches (was: first match). Reader prompt asks for plain-text maths.
- Tests: symbolic.test.ts, photoDoubt.test.ts (the sphere question, 3F/8 picked). 369 pass; typecheck, build, migrations OK.
- Next: retest the same photo on the live site. Unsure: options mixing two symbols (e.g. kq²/r) still fall back to unverified.

## 2026-11-04 — Photo doubts: formula options (e.g. (sin θ/(2+3 sin θ))^1/2) checked by substitution
- Bug: options that are formulas in a letter (θ, g, l, v0) cannot be one number, so every such question ended as
  "could not verify". New `src/lib/agents/formula.ts`: reads student-style maths (θ→theta, ^1/2 → square root,
  "3 sin θ" → 3*sin(theta), √), and the solver keeps the letters as names. CODE runs the working and every option at 4
  fixed sample values of the letters; the answer shows only when exactly one option agrees at every sample (a letter
  that does not cancel, or wrong working, matches nothing → one retry → hidden). Letters must look like variables and
  appear in the question; options must contain an operator, so "9 J", "A and C only", "O2"/"CO2" never count.
  `runWork` takes the sample values. The answer card shows the matched formula instead of a number.
- Tests: formula.test.ts, photoDoubt.test.ts (pendulum question → A). 376 pass; typecheck, lint, build, migrations OK.
- Next: retest the pendulum photo live. Unsure: formulas with trig in degrees written as sin 30°-style mixes still fall back.

## 2026-11-04 — Photo doubts: every NEET option style read correctly (all subjects)
- Audit found 7 of 13 common option styles misread by the old first-digit reader: ratios (1:2 → 1, 9:3:3:1 → 9),
  roots (2√2 → 2, 1/√2 → 1), π (2π → 2, π/2 → 2), "zero" → nothing. Each one hid a correct answer.
- New `src/lib/agents/optionValue.ts` reads units, ×10^n / superscripts / 3e8, fractions, √, π, words, %, 2-part
  ratios (1:2 = 0.5); 35-case test across Physics, Chemistry, Biology. Multi-part ratios (9:3:3:1, 1:2:1) get their own
  check: the solver lists the parts ("ratio": [steps]) and code compares proportions; genetics crosses take this path
  even when read as theory. "25%" also matches a probability of 0.25.
- Allowed constants extended (0.693, 2.303, log values, 0.0591, 13.6 eV, Bohr radius, Rydberg, 931.5 MeV, 1240 eV nm,
  amu, Stefan, Wien, atm, 298 K, speed of sound, Earth/Sun data). Retry message now says how code read each option and
  hints at unit or rounded-constant (g = 10) mismatches. Prompt: step names ignore case.
- "Could not verify" card is no longer a dead end: clearer message (en/hi) + "Guide me step by step" button.
- Formula options never fire on number-with-unit options ("2 m/s"); g allowed as a letter even if not written.
- Tests 418 pass; typecheck, lint, build, migrations OK.
- Unsure / still hidden by design: wrong model working after one retry, options mixing two symbols (kq²/r), missing data.
  Next: read Vercel logs for `photo doubt unverified <reason>` after a week to find any new pattern.

## 2026-11-05 — Amazon Bedrock as an LLM provider (to use the AWS credit)
- `src/lib/llm.ts`: `LLM_PROVIDER=bedrock` calls Claude on Amazon Bedrock with a Bedrock API key
  (`AWS_BEARER_TOKEN_BEDROCK`, region `AWS_REGION`, default ap-southeast-2) through the same Messages format as the
  Anthropic provider (text, images, tool use). `LLM_MODEL` / `LLM_FAST_MODEL` hold a Bedrock model or inference-profile id.
  No AWS SDK, no new dependency. Anthropic and Gemini behave as before. Tests: llmBedrock.test.ts.
- Not yet run against real Bedrock: Claude access on the AWS account is still being set up (use-case form, verification).
- Next: set the three env vars in Vercel, run one real call, then measure the cost of one lesson against the $100 credit.
  Unsure: whether AWS credits are charged for Claude on Bedrock (it is a third-party model) - check Billing → Credits after
  the first calls and stop if it bills the card.

## 2026-11-05 — Model bake-off for lesson writing (`npm run lessons:compare`)
- New `scripts/lessons/compare_models.ts`: the same first N sections of the chosen chapters go through each writer model;
  ONE checker model and the same code checks (rule 4) judge every lesson. Prints per model: approved %, failed calls,
  tokens in/out, seconds per lesson, top failure reasons, and cost per approved lesson when `--price MODEL=in:out`
  (USD per million tokens, from the Bedrock pricing page) is given. Saves every lesson to a JSON file to read by hand.
  Writes nothing to the database. Job loading moved to `scripts/lessons/jobs.ts`, shared with generate_lessons.ts.
- Not run yet: needs a working Bedrock key (LLM_PROVIDER=bedrock, region eu-north-1 where Claude Opus 5.5 showed in the
  playground) and the model ids. Next: run 2-3 chapters (one per subject) with Sonnet / Opus / Haiku, read a few lessons
  yourself, then set LLM_MODEL. Unsure: approved % alone can hide dull lessons, so the saved JSON must be read.

## 2026-11-05 — Hold-out result page for all subjects (no model calls, no new fitting)
- `scripts/forecast/holdout_summary.py` reads the leakage-safe backtest files and writes `docs/PREDICTION_RESULTS.md`
  (Biology, Physics, Chemistry; 2021–25 test years and the 2026 hold-out). Reading the top 25% of NCERT by our ranking
  covered Biology 44% (random 23-25%), Physics 56-57% (24-25%), Chemistry 35% test / 51% in 2026 (19-22%); top 10 chapters
  in 2026: Biology 43%, Physics 52%, Chemistry 57%. Test: `test_holdout_summary.py`.
- Wording follows rule 9 ("high-probability topics"). Unsure: 2026 is a single year, so Chemistry's jump (35% → 51%) may
  be luck; the figures do not combine subjects, and Botany/Zoology are reported together as Biology.
- Next: re-run after each `npm run pipeline` (the summary only reads its outputs); add 2027 only after the paper exists.

## 2026-11-05 — Cost guard (money limit + meter) and /demo page
- **Cost guard.** The token budget already covered student and automatic AI calls. Added an optional MONEY limit:
  `LLM_PRICE_IN_USD_PER_M`, `LLM_PRICE_OUT_USD_PER_M`, `LLM_MONTHLY_BUDGET_USD` (`src/lib/llmSpend.ts`, pure and tested).
  Calls now stop at 100% of either budget (tokens or estimated dollars); "close to the limit" shows from 80%. No prices set
  → behaves exactly as before. `/admin/business` has a new "AI spend this month" card: bar, tokens, estimated cost, calls
  by purpose. No migration (uses `llm_usage`). `.env.example` and `docs/DEPLOY.md` updated.
- **/demo** (public, no sign-in, no model calls, writes nothing): photo answer confirmed vs refused, a sample lesson with a
  common trap and a check, one practice question marked +4/-1/0 by the real rules, and the 2026 hold-out reading figures
  (docs/PREDICTION_RESULTS.md). All text is original (rule 6). `src/config/demo.ts`; `demo.test.ts` recomputes the sample
  key by code and checks the lesson's numbers. Checked on a 390 px screen: no sideways scroll, marking works.
- Tests 432 pass; typecheck, lint, build, migrations OK.
- Unsure: dollars are an estimate from one blended price per direction (a cheaper fast model makes it a little high).
  The hold-out figures on /demo are hand-copied constants; update them if the pipeline changes the backtest.
- Next: set the three price/budget env vars in Vercel once the model is chosen; share /demo with the financier; add a
  link to /demo from the home page if you want it public.

## 2026-11-05 — Photo solver: two-symbol formula options; mobile layout audit
- **Photo solver.** Options such as `kq²/r²`, `GMm/r²`, `mv²/r`, `½mv²`, `\frac{kq^2}{2r}` and `sqrt(2gl)` were never checked
  (only spaced forms like "k q^2 / r^2" worked). `formula.ts` now reads unicode powers (²), glued letters (kq = k·q), ½ ¼ ¾,
  LaTeX fractions (always bracketed: `\frac{kq^2}{2r}` = kq²/(2r)), and keeps capital and small letters apart when both appear
  (G and g, M and m → `<letter>_cap`, applied to the model's working too). Refused on purpose, so nothing wrong is confirmed:
  typed division followed by glued symbols (`kq²/2r`, `mv/rs`: two readings), and options that contain words ("Both A and B",
  "only"), or have no maths cue at all. Prompt now says: one letter per symbol, exact capitals, `*` between letters.
  Tests: formula.test.ts (styles, G/g, refusals) and photoDoubt.test.ts (Coulomb force picks C; ambiguous option never verified).
- **Mobile audit.** Browser check of all 13 public pages at 320 and 390 px, light and dark: no sideways scroll, no clipped
  text. Fixed small tap targets (were 15-36 px; now 44 px): footer and legal links, logo link, language switch, home "Sign in",
  offline "Try again", contact email link, demo Privacy link. Student screens could not be opened here (they need a signed-in
  account), so they were reviewed in code: test player question palette now 6 columns of 44 px buttons on phones (was 8 × 32 px);
  submit dialog scrolls on short landscape phones; admin quality table scrolls sideways instead of widening the page.
- Tests 439 pass; typecheck, lint, build, migrations OK.
- Unsure: signed-in screens (today, ask, progress, test player) still need a real look on a phone, at 320 px and in dark
  mode. Inline text links inside sentences stay small (allowed by the WCAG 2.5.8 inline exception).
- Next: photo-retest on the live site with a two-symbol question (e.g. Coulomb force) once a model key works; open the signed-in
  screens on a real phone.

## 2026-11-05 — No-credit hardening: privacy, spend banner, demo guard, launch checklist, a11y
- **Data export** (DPDP access): Profile → "Download my data (JSON)" → `/api/me/export`, read through the student's own session
  (row level security), 3 downloads per 10 minutes (`src/lib/rateLimit.ts`, per server instance). Erasure and parent consent already existed.
- **Spend guard**: red "AI calls are stopped" banner on every admin page (`src/app/admin/layout.tsx`); 3 more `llmSpend` tests.
- **Demo figures**: `demo.test.ts` now fails if `/demo` hold-out numbers differ from `docs/PREDICTION_RESULTS.md` (was hand-copied).
- **Accessibility** (code review of student screens): `<html lang>` now follows the student's language (`HtmlLang.tsx`) so Hindi is read
  correctly; delete-account box got a label. Focus rings, alt text, reduced motion, 44 px buttons were already fine.
- **Offline/resume**: reviewed `offlineAttempt.ts` and the player: answers queue on the device, survive refresh, clock offset kept. No change needed.
- **Question bank rescan** (live database): 0 drafts can go live without a model. About 150 pyq drafts remain: ~45 formulas typed from the
  page image awaiting a check, ~16 minus-sign, ~30 need a figure, ~15 cut off or split formulas, ~7 no/several answers (stay draft by rule 1/5).
  They need the model-based second check once a key works (`scripts/data/apply_pc_checks.py`).
- **docs/LAUNCH.md**: launch checklist incl. Vercel Firewall rate-limit rules.
- Not done: signed-in screens were reviewed in code only, not on a real phone (needs a signed-in account).
- Fix (2026-11-06): Vercel build failed on `/admin/active` ("unstable value new Date() while prerendering"): the admin banner read
  the month at build time. Banner now renders inside Suspense after `await connection()`. Local builds missed it because they
  have no Supabase env (the spend read failed before reaching the date). Deployed via the Vercel connector.

## 2026-11-06 — Goal Agent (student autonomy, phase 1)
- New `src/lib/agents/goalAgent.ts` (pure, tested): target score + prediction + marks lost per subject → status, weekly
  pace, reachable score, subject weights, mission size, mock gap. Study Agent ranks concepts with the weights and uses
  the size and mock gap; goal reasons show in "Why this". Server: `src/lib/agent/goal.ts`; logged as agent "goal".
- Today: "Your goal" card (set / change target, predicted now, needed per week, status). Migration 0039
  `profiles.target_score` (100–720, own row only), applied and locked.
- Plan for the rest: docs/AUTONOMY_PLAN.md. Tests 455 pass; typecheck, lint, build, migrations OK.
- Unsure: the mission job reads the stored prediction (refreshed when the student opens Today), so a student who
  never opens Today plans on an older prediction. 15 marks/week as "realistic" is a judgement call; tune with real data.

## 2026-11-06 — Student autonomy phase 2: Weekly Review, Comeback, Exam phase, Mock Analyst
- New pure agents (tested in `phase2.test.ts`): `mockAnalyst.ts` (exam rules from full mocks), `weeklyReview.ts`
  (week vs last week, predicted change, most improved, next focus). Study Agent: `comebackDays`, 10-question comeback
  after 3+ missed days, revision phase (last 60 days: studied concepts only, 8 old mistakes). Goal plan has `phase`.
- Server `src/lib/agent/goal.ts`: `mockRulesFor`, `weeklyReviewFor`, `snapshotPredictions` (weekly cron, agent "goal",
  action "week_snapshot"). Today: "Your week" and "Your exam rules" cards; mock-day reasons include the top 2 rules.
- Tests 464 pass; typecheck, lint, build OK. No migration (agent_events stores the snapshot).
- Unsure: the first week shows no score change (no snapshot yet). Rule thresholds (40% wrong, 4 guesses, 12-point
  time gap, 10 blanks) are first guesses; tune with real mock data.

## 2026-11-06 — Phase 4: self-improving learning system (items 1–8)
- Migration 0040 (applied, locked): question_stats, student_ability, option_misconceptions, experiment_state, classes,
  class_members (RLS: server writes; students read own ability/memberships; owners read own classes).
- Python: `scripts/ml/irt_fit.py` (Rasch with priors, rest-ability discrimination, flags), `experiment_report.py`
  (conservative winner rule); tests `scripts/ml/test_learning.py`. TS: twin, experiments, misconceptionAgent, fatigue,
  topMistake, classes (+ tests). Pipeline workflow now runs the learning jobs and writes the forecast record JSON.
- Missions: twin-zone picking, flagged questions skipped, misconception fix set, break advice, experiment arms logged.
- Pages: `/forecast-record` (public), `/class`, `/class/[id]`; report page tutor card; profile link to classes.
- Tests 481 pass; Python tests pass; typecheck, lint, build OK.
- Unsure / needs data: only 9 students and 238 answers today, so the twin, flags, experiments and fatigue stay quiet
  until real use grows. Teacher/class flow is English only. Privacy notice should mention classes (lawyer item).

## 2026-11-06 — Teaching Engine: root cause, mastery stages, learning path
- New chapter prerequisite map (config) and `teacher.ts` (tests in `teacher.test.ts`). Study Agent fixes the weakest
  foundation first; Today shows "Your learning path". Server: `learningPathFor` in `src/lib/agent/goal.ts`.
- concept_prerequisites table stays empty: the map lives in config (rule 3). Tests 488 pass; typecheck, lint, build OK.
- Unsure: the map is chapter-level and hand-written from the NCERT order; a data check (do students weak in a
  prerequisite really do worse on the chapter?) should confirm or prune links once there is enough data.
- Fix (2026-11-06, from phone screenshots): "1 missions done" wording; the learning path now measures a chapter by
  the student's own answers (share right, last 60 days) like "Your weakest chapters", because concept_mastery counts
  quick guesses at low weight and showed no strength for a chapter answered 3 times. 0–25% on few answers = "Learn".
- Fix (2026-11-06): goal card without a prediction now says how many answers are needed and has an "Answer them now" button (resume or start today's mission, else the test builder).
- Today page simplified (2026-11-06, founder: "confusing"): four sections in order — Do this now (mission; "Why this" folds), Your next step (learning path), Your goal and progress (goal, week dots, week, exam rules), and More tools folded (practice, agent/coach, AI reading order, quick actions, tiles, share).
- Goal flow fix (2026-11-06, founder test: 15 Biology answers, card still said "20 more from today's mission"): the prediction needs answers in every subject (Physics 20, Chemistry 20, Biology 40), so a Biology mission could not complete it. Goal card now shows what is still needed per subject and "Answer these N now" builds a test of exactly those (`startPredictionTest`, `src/lib/goalTest.ts`). Progress section now shows the score/streak/coverage tiles and "Missions done this week: n of 7".
- First-run clarity (2026-11-06, founder: new students see no clear target or what the app does):
  onboarding asks an optional target score (migration 0041 insert grant, applied, locked) and adults now land on
  /today (was /profile; minors still go to /profile for parental consent). Today opens with "Your plan: {target} in
  NEET {year}" (`StartCard.tsx`): what the AI does, 4 steps (target → predicted score → first mission → weekly
  mock) with a progress bar and one button on the current step; hidden once all 4 are done; the goal card is not
  repeated while it shows. A tools row right under it (`ToolsRow.tsx`: revise mistakes, weak chapters, study coach,
  notebook, all tools — opens and scrolls to the folded "More tools") so tools are reachable without scrolling.
- Polish after a phone-width render (2026-11-06): tool chips no longer wrap (one line, sideways scroll); the top banner drops its "solve N more questions" line while the plan card shows (no duplicate message). Checked light and dark at 390 px.
- Polish (2026-11-06, phone check of a new account): streak tile says "0 days"/"1 day" (was "day(s)"); the 7-dot strip is the last 7 days, now labelled so and with a done/missed colour key (red dots were unexplained).
- Plan card step 1 has "Skip for now" (cookie goal_skip, this device): the step shows "skipped" and the card moves on; the goal card then appears in "Your goal and progress" so the target can be set later. Weekly jobs confirmed scheduled: Vercel /api/agent/weekly Sunday 18:30 IST (parent emails + prediction snapshot), GitHub pipeline Monday 02:00 IST (difficulty fit, distractor tags, experiments, forecast record).
- Today visual redesign (2026-11-06, founder: "organised and beautiful"): mission is the one bold card (`MissionCard.tsx`: kind badge + time, up to 2 topics + "n more", full-width Start, folded reasons); sentence-case section headings instead of all-caps labels; tool chips with icons; even tile grid; last 7 days as day circles with ✓, missed and today ring (`WeekDays`). Step 2 text and button now show the same number (questions in the one test). Checked at 390 px light and dark.
- Font fix (2026-11-06, vivo phone screenshot): headings/buttons looked regular because the phone's system font has no semi-bold. h1–h3, .font-semibold and .font-bold now use self-hosted Sora (400/600/700, as in the logo); body text stays on the system font (Hindi unaffected).

## 2026-11-06 — NCERT reader rebuilt: cleaned text, Key notes and Full text
- Founder: reading pages "look messed up" (most important part of the app). Causes found in the data (25,418 lines):
  running heads inside sentences, "Reprint 2026-27", lost powers (3 × 109), units (m2/s2), formulas (3H2), PDF
  arrows (5' à3', DNAàRNA), the contents list glued to the first sentence, and each section shown as one paragraph
  with a coloured background on every sentence.
- `src/lib/ncertClean.ts` (display-only, never adds words; 10 tests on real lines) and `src/lib/notes.ts` (paragraphs,
  list points, "Think" questions, key points = gold/high/asked lines minus lead-ins; tests).
- Reader `/ncert/read/[chapterId]`: opens on **Key notes** (bullets per section, amber = asked most, "Asked n×"),
  switch to **Full NCERT text** (book paragraphs, lists, Think boxes, gold lines highlighted), contents with jump
  links, progress colours only when asked for (`?marks=1`). Sora headings, 17px/1.8 body, max width 3xl.
- Not fixed (needs a per-line repair pass, e.g. the two-check AI rule once a model key works): figure captions spliced
  mid-sentence ("…a free Figure 5.1 A Polynucleotide chain phosphate…"), margin labels ("Central dogma In some
  viruses…"), letter-spaced words ("h e l i x"), broken equations in Physics/Chemistry.
- Reader, part 2 (2026-11-06): figure captions and figure/margin labels now removed using the PDFs themselves:
  `scripts/ncert/furniture.py` lists every text printed smaller than the body (captions, labels) per chapter →
  `data/processed/ncert_furniture.json` (Biology XI + XII, 34 chapters; PDFs from the earlier extraction). The reader
  removes captions inside sentences, the rest of split captions and label words next to them, labels that break a
  sentence (capital after), and re-joins letter-spaced words from the chapter's own words. Check on 25 random real
  Biology lines with spliced captions: 25/25 caption-free, ~20 read exactly as the book; a few labels between ordinary
  words remain on purpose (removing them by rule could delete real text).
- Physics and Chemistry: their PDFs are not here (ncert.nic.in is blocked from this workspace), so their captions and
  equations are not fixed yet. Equations lose fractions/powers in any text extraction; the real fix is to show the
  equation as a crop of the NCERT page.
- Reader, part 3 (2026-11-06): Physics and Chemistry. NCERT books downloaded by the founder (8 zips in
  C:\Projects\infinitmind-ai\data\raw\ncert; ncert.nic.in is blocked from the workspace and from the PC's linked
  shell). Part-2 books continue numbering (keph2 +7, kech2 +6, leph2 +8, lech2 +5; checked on each first page).
  - Captions/labels for all 79 chapters in `data/processed/ncert_furniture.json`. Small-print labels are only removed
    when short (Chemistry prints problems and notes small too).
  - `scripts/ncert/equations.py`: every numbered display equation "(12.6)" cropped from the page as WebP (watermark
    removed) → `public/ncert-eq/<chapter>/<n>.webp` (554 images, 2.6 MB) + their PDF text in
    `data/processed/ncert_equations.json`. `src/lib/ncertEquations.ts` swaps the flattened equation before its number
    for the image only when the text matches the PDF's (references like "Eq. (12.3)" untouched); images invert in dark mode.
  - Not covered: un-numbered inline maths (stays as cleaned text), equations whose number shares a line with other
    text (skipped rather than cropped badly), Chemistry XII units 4–10 (few numbered equations).
- Reader, part 4 (2026-11-06): NCERT figures. `scripts/ncert/figures.py` crops every captioned figure (796 across 79
  chapters, 14 MB WebP in `public/ncert-fig/`, index `data/processed/ncert_figures.json`): drawing/picture shapes near
  the caption grown into one cluster with their labels, never over body text, header band ignored, ≥3 shapes required.
  Uses PyMuPDF's bbox log (get_drawings ran out of memory on heavy Biology pages). Random samples checked by eye
  (12/12 clean on the final run). Reader shows each figure once, after the paragraph that first mentions it (Full text)
  or at the end of its section (Key notes). Few figures: bio11-ch01, phy11-ch01, che12-ch07 (mostly tables there).

## 2026-11-06 — Real-paper mocks (year mocks)
- New: `/mock` lists "Real NEET papers, as in the exam": one past sitting (NEET 2013 – 2026 re-exam, 15 papers) in
  today's pattern (45 P, 45 C, 90 B, 180 min, +4/−1), in the paper's printed order. A real paper has the real exam's
  difficulty and topic mix, so the score maps straight to the NEET {RANK_YEAR} rank card in the report.
- Pure builder `src/lib/agents/yearMock.ts` (+ tests): 2021–2024 200-question papers keep Section A + first 10 of
  Section B per subject (`OLD_SECTION_B` in config); non-live questions are replaced by a live past-paper question from
  the SAME chapter, nearest year; never-extracted slots from the same subject group, nearest year. Fills counted and
  named in the test title and the list ("N from this paper; M replaced").
- Server `src/lib/agent/yearMockServer.ts`; action `startYearMock`; a retake reuses the student's same test.
- Live check (SQL): 131–176 of 180 per paper are original (2026 re-exam 176, 2026 main 131).
- Next: student difficulty stats (question_stats n≥5) are still too thin to calibrate; revisit when there are more
  attempts. Unsure: none.

## 2026-11-06 — Biology diagram questions inside every practice set
- Not a separate practice: every set with Biology now carries diagram questions at the real paper's rate
  (`BIO_DIAGRAM_SHARE` 0.06 ≈ 5 per 90 Biology; NEET 2024 had 7, 2025 had 4), at least 1 once a set has 5+ Biology
  questions (`BIO_DIAGRAM_MIN_SET`). Pure rule `src/lib/agents/diagrams.ts` (+ tests): replaces Biology questions in
  place, same subject (section counts kept), same chapter first, unseen first; review items never replaced.
- Applied in: built mocks + chapter tests (`pickQuestions`; chapter tests only from the chosen chapters), weekly
  mock, daily mission (mock and concept sets), pace drill. Year mocks already contain their paper's own figures.
- Supply: 47 live Biology diagram questions (19 Botany, 28 Zoology), all past-paper. A daily student will start
  seeing repeats in about 1–2 months. Next: original diagram questions from the extracted NCERT figures, needs a
  quality gate that checks against the image.

## 2026-11-06 — Original Biology diagram questions from NCERT figures
- `scripts/ncert/diagram_questions.py` (+ tests): cuts each NCERT Biology figure as figures.py does, paints out every
  label and letters four of them A–D in place (leader lines unchanged), NEET style: "Identify the parts labelled A, B,
  C and D" (four rows, three are swaps) or "the part labelled C is". KEY = NCERT's own label at that position, read from
  the PDF text (Class 11) or by tesseract OCR for labels drawn into pictures (Class 12), an OCR'd label kept only when
  read with ≥80 confidence AND used word-for-word in the chapter's NCERT text. Skips flow charts (few shapes), figures
  that already use letters, fragments/titles, repeated or singular/plural names, letters too close together.
- 47 questions (45 figures: 37 Class 11, 10 Class 12) → `public/ncert-dq/` (1.3 MB) and `src/data/ncertDiagramQuestions.json`
  (bundled server-side only: holds keys). Reviewed every label set; spot-checked images.
- Go-live (rule 4): night job `/api/agent/diagrams` (pg_cron 0047, IST 23:35–06:35 every 10 min) first adds new rows as
  drafts, then `diagramGate.ts`: blind solve with the image must equal the key, then a separate strict image check
  (letters legible, one part each, no answer text left in the picture, key correct, NEET level vs 3 real NEET diagram
  questions). Fail → stays draft with the reason, never retried; key never changed. Approved ones are auto_approved
  and join every practice set through the diagram rule (diagrams.ts).
- Next: Class 12 yields fewer (labels drawn in pictures, OCR is strict); more figures could come from the Exemplar.

## 2026-11-06 — Today tools buttons: responsive and aligned
- `today/ToolsRow.tsx`: was a sideways-scrolling row (buttons cut off at the phone's edge). Now phones get a 2-column
  grid of equal-height buttons (an odd last one spans both columns, labels wrap, Hindi fits); from `sm` up, one
  wrapping row of pills. Visible keyboard focus, hover state. Checked at 360 px and 1024 px in English and Hindi.

## 2026-11-06 — Today: the plan comes first
- Order is now: hero → **Your plan** (goal card + any coordinator change) → Do this now (mission, reminders, tools)
  → next step → Your progress → more tools. Before, the plan sat below the mission, coordinator and path cards.
- Goal card made compact: predicted / target / needed-per-week tiles, a progress bar, today's update, the dated
  checkpoints; "where the marks are" and the daily routine fold into one row; full-width "Open your full plan" on
  phones. The lead sentence shows only when there is no roadmap (it repeated the update). Checked at 360 / 1024 px.

## 2026-11-07 — Welcome walkthrough for new students (/welcome)
- Shown once: Today sends a student whose `profiles.welcome_seen_at` is null to /welcome (migration 0048); the page
  marks it seen. Also linked from Today → More ("How this app works"). Existing students see it once too.
- 4 screens, deterministic (no AI call: instant, free, never wrong), English + Hindi, personal from the profile:
  1 hello + days to the exam + target; 2 the AI study team (Planner, Examiner, Teacher, Coach, Reminder) in plain
  words; 3 how they reach the target (starting test → daily mission → regular mocks → plan re-drawn daily) + a line
  for their year (Class 11 / 12 / drop year / no class set); 4 first days (today / tomorrow / this week) + three
  habits. One button at the end: start the starting test, or ask a parent to approve (under 18), or go to Today.
- `src/lib/agents/welcome.ts` (+ tests: personalisation, consent path, every key in English and Hindi). Previewed at
  360 px in both languages.
- Same day: welcome is now a swipe slider (native scroll-snap). Phones: swipe left/right with a "Swipe to see more"
  hint, no Next button; wider screens: Back / Next. The slider's height follows the slide in view; the action buttons
  sit at the end of the last slide. Fixed: buttons hidden under the bottom tab bar (page now keeps room for it).

## 2026-11-07 — Overnight check of the automation, and two fixes
- Checked (pg_cron + agent_runs + agent_events): every scheduled call fired and answered 200. Daily job 06:49: 5
  missions, weekly mock. Coordinator: 4 students with missed days → 2 light days (rules). Diagram gate: 39 of 47
  NCERT-figure questions approved, 8 kept as drafts (blind solver disagreed / letters unclear). Solutions: 59 saved,
  231 refused by the checks (136 "NCERT does not support the key", rest code could not verify) — working as designed.
- Problem 1: the solutions job made 263 AI calls by 06:30 and used up Gemini's free daily quota → the 06:49 question
  writer got 429 "exceeded your current quota" (students' daytime AI would too, until the 13:30 IST reset).
  Fix: night jobs share a daily allowance (`NIGHT_AI_CALLS`, default 120, `llmBudget.ts`) and run only after midnight
  IST (migration 0049), so the cap applies per night.
- Problem 2: mission reminder e-mails have failed every day since 31 Oct (SMTP provider refused; the real reason was
  thrown away). Fix: the event now stores the mail server's error with addresses masked. Next run 06:49 tomorrow shows
  the cause. Likely the Gmail app password (SMTP_PASS) was revoked/changed — founder to check. The same SMTP sends
  parental-consent e-mails.

## 2026-11-07 — Worked solutions: wider evidence and one retry for the 187 held back
- Concept questions failed mostly because the explainer saw only 3 linked NCERT passages (136 "NCERT does not support
  the key": 87 Chemistry, 49 Physics). New `solutionSources()` (rag/server.ts): linked passages + NCERT search on the
  question AND its options (same chapter first, then all NCERT), up to 6, plus up to 3 credited OpenStax passages
  (rule 6). The explainer prefers NCERT (rule added only when an OpenStax passage is present); the separate second
  check is unchanged. Saved sources keep the OpenStax credit/link; the report fetches their text from depth_passages.
- Calculations: a question that failed before is retried once; with `LLM_STRONG_MODEL` set (not set now) the retry
  uses that model. Code still recomputes every step and the result must equal the official key.
- Retry rule `partitionFailures()` (solutions.ts, tested): failures under checks v1 are retried once under v2;
  "code got (X), official key is (Y)" never (rule 5). Runs inside the 120-calls-a-night allowance (~2 nights).
- The 5 key disagreements, checked by hand: 4 keys correct (AI erred; 2 depend on a figure). One looks wrong in our
  data: 2009_AIPMT_prelims_X_q22 (wire 12 Ω/m, circle r = 10 cm, between diametric points): physics gives 0.6π Ω
  = (D); our key says (A) 3 Ω. Not changed (rule 5) — founder to check against the official key.

## 2026-11-07 — Coordinator understands common messages without the AI
- Found: the founder's "today i am ill" (12:39) got "I could not think this through" twice: replies to typed messages
  needed the AI, and Gemini's free daily quota was used up (resets ~13:30 IST).
- `intentFromMessage()` (coordinator.ts, tested): English / Hindi / Hinglish rules for illness → 3-day pause (accept),
  school exams → 6-day pause (accept; a NEET mock test is not a school exam), away → 3-day pause (accept), tired /
  stressed → 2 light days at once. Used when the AI is off, busy or out of quota; the AI still answers everything
  when it can. Other messages keep the "try again" reply. New EN/HI texts coIll, coSchool, coAway, coTired.

## 2026-11-07 — Watchdog agent
- `src/lib/agents/watchdog.ts` (pure, tested): from a snapshot of the last 36 h decides ok / warning / critical with
  issues that each say what broke, why it matters and the fix: missions job missing after 8 am (critical, auto-repair:
  the watchdog runs it), missions partly failed, scheduler silent > 3 h (hourly outreach as heartbeat), reminder e-mails
  refused with no success (critical, the mail server's reason and days in a row), AI out of daily quota (students told
  "try later" or a job refused for quota), AI budget ≥ 80% / stopped, app-error spike, any job failed today.
- `watchdogServer.ts`: gathers the snapshot, repairs, alerts only NEW issues (vs the previous check) by push to the
  admins' devices (ADMIN_EMAILS users with reminders on) and by e-mail; result stored in agent_runs (job watchdog).
  Route `/api/agent/watchdog`; pg_cron 08:05, 14:05, 20:05 IST (migration 0050). /admin/quality: "System health" card.
- Founder: turn on reminders (Today) while signed in with the admin account, so watchdog alerts reach your phone even
  while e-mail is broken.

## 2026-11-07 — Bedrock: temperature dropped for Claude 5+ models; account still blocked
- Bedrock calls to Claude Sonnet/Opus 5.5 reject `temperature` ("deprecated for this model"); `noTemperature()` in
  llm.ts now omits it for the Claude 5 family and later (Opus/Sonnet/Haiku 5.x, Fable, Mythos); older models and
  Gemini unchanged. Test in llmBedrock.test.ts.
- AWS account: long-term key (ABSK…) accepted, all Claude inference profiles ACTIVE (eu-north-1, us-east-1), but every
  call returns "Operation not allowed" / "account is currently being verified". Bake-off waits for AWS.

## 2026-11-07 — Self-healing agent (on top of the Watchdog)
- Fixes only what is safe, reversible and checkable; every fix switches itself off; never keys, passwords, billing,
  answer keys, content or code. Switches in `ops_flags` (migration 0051, service role only), `src/lib/ops.ts`
  (30 s cache, fresh reads for the watchdog, a DB error counts as off), rules in `src/lib/agents/healer.ts` (tested).
- **AI saver** (`budgetedLLM` → `healed()`): a quota refusal (429 + quota/RESOURCE_EXHAUSTED, not a short rate limit)
  turns it on until the provider's daily reset (next midnight Los Angeles). While on: background purposes (solutions,
  checks, generate, diagram checks, cards, lessons) stop at once (their jobs end as "busy"); students' calls use the
  backup model (Gemini Flash-Lite, own allowance; `LLM_SAVER_MODEL` overrides); a student call refused for quota is
  retried once on the backup model.
- **E-mail down**: 3+ refusals and no success in a reminder run → on. Reminders and outreach stop e-mail attempts
  (push only); consent requests return "email_paused" and the profile explains (EN/HI). Once a day (08:05 check) a
  test e-mail to the founder switches it back off when delivered.
- **Missions**: a missions job that ran but failed for some students is retried (`retry_missions`); a missed job is
  run (`run_daily`, from before).
- Watchdog reports the switches ("E-mail is down: reminders go by push only", "AI saver is on until 1:30 pm").
- Decided NOT to give students the parent-consent link to forward (they could approve themselves; DPDP).

## 2026-11-07 — Memory agent: memory checks in every daily mission
- Found: the memory model (line_mastery: stability, due date; migration 0019) was updated by every answer, but nothing
  brought due lines back: 36 of 55 practised lines were past due.
- `src/lib/agents/memory.ts` (pure, tested) + `src/config/memory.ts`: lines already practised (reps > 0) with predicted
  recall < 90% (0.9^(t/S)), ranked by NEET tier weight × (1 − recall); for each, an approved question linked to the line
  (unseen first, one per line, never already in the mission). Count: 20% of the mission (2–5), 1 on light days or
  missions ≤ 10, 30% (max 8) in the revise phase. `withMemoryChecks` keeps the mission size and never replaces review,
  misconception or re-check questions. The answers update the memory model as before, so each fact returns later.
- Wired in `ensureTodayMission` (not on mock days); reason `rsMemory` (EN/HI) on the mission card; `agent_events`
  memory/checks logs the picks with their recall (for checking the model later against memory_calibration).

## 2026-11-07 — Doubt follow-up agent
- A doubt counts as solved only when the student answers a NEW question on it. Table `doubt_followups` (migration
  0052, RLS: own rows; in the data download; erased with the account). No doubt text stored: chapter + question ids.
- Recording (`src/lib/agent/doubtsServer.ts`, after the reply via `after()`, never breaks the answer; tracked students
  only): doubt tutor (cited NCERT passages), step-by-step tutor (first turn), photo doubts (theory/judged: cited
  passages; numerical: NCERT search on the question; bank match: that question's passages, the photographed question
  itself excluded) → up to 12 approved related questions (question_chunks).
- Rules `src/lib/agents/doubtFollowup.ts` (tested): from the NEXT day, within 7 days, at most 2 a mission, newest
  doubts first, unseen question first, never one in the mission or already used. Right → passed; wrong → one more try
  2 days later with another question; wrong again → failed. Skipped missions put the follow-up back in the queue.
- Missions: added after the memory checks (not on mock days), protected from replacement, reason `rsDoubt` (EN/HI);
  `completeMission` marks follow-ups answered in any test.

## 2026-11-07 — Three agents: NTA updates watcher, mock post-mortem, revision sheets
- **NTA updates watcher** (`agents/ntaWatch.ts` + `agent/ntaServer.ts`, tested; table `nta_notices` + pg_cron 09:05
  and 17:05 IST, migration 0053; route `/api/agent/nta`). Reads neet.nta.nic.in; keeps PDF links on government hosts
  only; date from the file name; classifies (registration, correction, city, admit card, exam, answer key, result,
  syllabus important; advisory, press releases, refunds listed only). First run learns what is there (no flood).
  New important notices: one push to students with reminders on; a "Official NTA update" card on Today (14 days) with
  the official PDF. An unreadable page or zero notices fails the job, which the Watchdog reports.
  Not done: reading dates out of the PDFs into the plan (needs PDF parsing; the card links the official PDF instead).
- **Mock post-mortem** (`agents/postMortem.ts`, tested; `agent/postMortemServer.ts`; page `/mock/review/[attemptId]`,
  linked from reports of tests with ≥ 45 questions). The 10 mistakes worth the most marks to win back (wrong = 5 at
  stake, blank = 4; winnable from question_stats p when n ≥ 5, else by kind): careless, easy skip, time sink (> 180 s),
  concept gap, blind guess (< 15 s), each with why, the NCERT passage, the full explanation link; "Retry similar
  questions" builds a test of one new question per mistake on the same NCERT line (1.5 min each).
- **Revision sheets** (`agents/revisionSheet.ts`, tested; page `/ncert/sheet/[chapterId]`, linked from the reader):
  most-asked lines (gold/high, times asked, last year; ✓ when known), the student's weak lines (wrong last or recall
  < 80%), quick-recall cards (approved line_cards). Print / Save as PDF with print styles. Respects NCERT_TEXT_MODE.

## 2026-11-07 — Revision sheet v2: quick, smart, AI-written and checked
- AI part per chapter, shared (`agents/sheetWriter.ts`, tested; table `chapter_sheets`, migration 0054): from the
  chapter's 40 most-asked/highest-tier NCERT lines (book order) the writer makes: the chapter in 60 seconds (5–7
  points), must-remember facts (8–12, key term bold, "asked N×"), numbers & terms (value must appear word for word in
  the cited line), memory tricks (≤ 3), NEET traps (≤ 4). Every item cites its lines. Code checks, then a separate
  checker drops any unsupported item; published only if ≥ 3 summary points and ≥ 5 facts survive (rule 4).
- Generation (`agent/sheetServer.ts`): the first time any student opens a chapter's sheet (via `after()`, the student
  never waits; one writer per chapter via a claimed "pending" row; failed → retry after 7 days) and at night in the
  diagrams slot for the most-weighted chapters (3 per run). Purposes sheet / sheet-check are background (AI saver)
  and inside the night allowance.
- Page `/ncert/sheet/[chapterId]` redesigned (`SheetView.tsx`): dark header (subject, ≈ NEET questions a year,
  ≈5 min read, "you know k of n most-asked lines" bar), colour-coded sections, the student's weak lines, tap-to-reveal
  recall cards (answers printed), "Test yourself: 5 questions, 5 minutes" (real questions on the sheet's lines, unseen
  first). Print/PDF: nav and buttons hidden, no side margin, sections kept whole. EN/HI labels; AI content English.
- Checked at 390 px and print with a sample chapter. Next: Hindi version of the AI part (back-translation check).

## 2026-11-07 — Clean NCERT lines everywhere a line is shown on its own
- Founder's screenshot (Motion in a Plane sheet): flattened equations ("(3.37) : ( ) h g v □□"), exercise questions,
  figure captions, worked-example lines and lines cut at "in Eq." were listed as "most asked". In the whole bank:
  ~460 lines with broken symbols, ~650 questions/captions, ~290 cut at "Eq.".
- `src/lib/ncertLineQuality.ts` (tested on real lines): `lineIssue()` → garbled_math (private-use/box glyphs, "( )",
  touching operators, equation-number starts, many one-letter tokens, a lone accented letter; × and ÷ allowed),
  question (Find/Calculate/Suppose/Neglecting/Let us/(a)…/?), caption (Fig./Table N.N + title, also run into text),
  example (worked calculation with ≥ 2 "=", or a story with a value and unit), cut_off ("in Eq.", trailing ":"),
  too_short, too_long (> 55 words: tables run together), needs_context ("It/So/Hence…", only when shown alone).
  `cleanLine()`: stray "**", trailing list numbers, spacing.
- Applied: revision sheet lists (alone), the AI sheet writer's input (and SHEET_PROMPT_VERSION → sheet-v2; only
  current-version sheets are shown, older ones are rewritten on next open), Learn first lines and re-check text.
- Writer prompt: no values from worked examples; formulas written as students write them.

## 2026-11-07 — Revision sheets show the NCERT figure a line refers to
- Lines that say "Fig. X.Y" now show that NCERT figure (from `public/ncert-fig/`) with its caption under the line, on screen and in print, for every chapter (`figureRefs` in `ncertLineQuality.ts`, `buildSheet` `figures`, `SheetView` `Figures`).
- A line that needs a figure we don't have is left out (`needs_figure`); "(a) to (c)" lines without a figure are left out; lost-symbol lines like "ΔtŽ" are caught as garbled.
- Printed sheet no longer repeats the chapter title in the header.
- Next: check a printed sheet for phy11-ch03 after the v2 sheet is generated.

## 2026-11-07 — Physics and Chemistry symbols fixed in sheets, Learn first and the reader
- `formatScience` / `fixPdfSymbols` (`ncertClean.ts`), used by the reader and, with the line id, by `cleanLine` in `ncertLineQuality.ts`:
  ® and ¾® → →, ¢ → ′, ´ → ×, ɵi/ˆk/iˆ → î/k̂, powers of ten (also "~10–7"), units incl. K⁻¹, formulas (not Physics),
  ions (Cu²⁺, SO₄²⁻, NO₃⁻, e⁻; bonds like "CH₂– CH₃" left alone), complexes [Zn(NH₃)₄]²⁺, electron configurations 1s²2s²2p⁶;
  ⊳ margin marks, bullets and footnote stars removed.
- Lines dropped when symbols can't be recovered: dingbats/control chars (✒0), lone hats, integrals, "v2 = u2 + 2as"
  (power vs subscript unknown), pasted "EXAMPLE 1.5"/"Problem 7.10", fill-in blanks.
- Audit over all 25,418 NCERT lines: ~1,100 shown lines now read correctly. Sheet version → sheet-v3 so AI parts regenerate from clean input.
- Unsure: some organic reaction-scheme lines (OCR junk like "–C25") still pass; can't be fixed from text.

## 2026-11-07 — Complete Hindi: questions, solutions, revision sheets, Learn first
- Found: only 39 of 5,869 approved questions had Hindi, 0 Hindi worked solutions, sheets and Learn-first lines English only.
- `src/lib/agents/translator.ts` (+test): English → Hindi with two checks before anything goes live: code (numbers incl.
  sub/superscripts, symbols, option/list labels, line breaks, bold, really Devanagari, length) and a second AI that must
  agree the meaning is the same (negations, values, correct answer). Answer keys and marking never read the Hindi.
- `src/lib/agent/translateServer.ts`: cache table `translations` (migration 0055); questions written to stem_hi /
  text_hi with `stem_hi_source = 'ai'` only when stem and all options pass; failed texts not retried for the same English.
- When it runs: Hindi student opens a test (waits up to 12 s, else background); report (solutions, background); sheet and
  Learn first (background, shows on next open); night job `/api/agent/translate` every 10 min 00:34–06:34 IST, own
  allowance TRANSLATE_NIGHT_CALLS (default 40/night), newest papers and Hindi students' questions first.
- Player: "English / हिंदी" toggle for Hindi students and a note when the Hindi is an AI translation.
- Not translated on purpose: mnemonics (a translated trick stops working), typed-answer recall cards (answers are checked
  in English).
- Unsure: whole bank needs ~5M tokens; at 40 calls/night ~2–3 months. Raise TRANSLATE_NIGHT_CALLS and
  LLM_MONTHLY_TOKEN_BUDGET to go faster (Gemini free tier, no cost). Watch first night's approve/fail rate.
- First live run (7 Nov, 8 calls): 42 questions + 104 options approved, 6 failed. Code caught 3 (numbers/lines); the
  second AI caught a real error (Solanaceae "superior" → "अधोवर्ती") but also rejected 2–3 for judging the science of
  deliberately false statements; checker prompt now says not to judge truth. Those few stay English (failed rows are
  not retried; delete them from `translations` to retry). About 200 questions a night at 40 calls → bank in ~4 weeks.

## 2026-11-07 — AI teacher step 1–2: NEET knowledge map status + the mistake map
- Step 1 (exam → NCERT map) checked: approved questions linked to NCERT lines — Physics 1,692/1,706, Chemistry
  1,532/1,710, Botany 956/1,311, Zoology 888/1,142. Biology gaps (~600 unlinked, ~100 without chapter) to improve later.
- Step 2, the mistake map: `src/lib/agents/trapTagger.ts` (+test) and `src/lib/agent/trapServer.ts`, table
  `question_traps` (migration 0056). Per approved past question: the idea it tests + why students pick each wrong
  option (kind: concept_confusion, wrong_fact, partial_knowledge, misread, calculation, units, formula, reversed).
  Writer sees question, official key, top 3 NCERT lines; code checks (exactly the wrong options, never the key, kinds,
  lengths, no "is correct" claims, "key doubt" recorded not acted on) + second AI must agree. Key never changed.
- Night job `/api/agent/traps` every 10 min 00:36–06:36 IST, allowance TRAP_NIGHT_CALLS (default 40), most-asked
  chapters and newest papers first; diagram questions skipped.
- Report: wrong/skipped questions show "Why (B) was tempting" + "Key idea" (Hindi via translations kind 'trap').
- Next: chapter-level trap clusters (top 10–15 misconceptions per chapter) for class scripts; review "key doubt" rows.
- Chapter misunderstandings: `src/lib/agents/trapClusters.ts` (+test), table `chapter_traps` (0057). A chapter's traps
  (≥ 12) grouped into 5–15 misunderstandings with the fixing idea and the questions behind them; code checks + second
  AI per group (rejected groups dropped); rebuilt when traps grow 25%. Runs after tagging in `/api/agent/traps`.
- Lesson library at night (AI teacher step 3 base): `src/lib/agent/lessonServer.ts`, `/api/agent/lessons`, cron 0058,
  one lesson per run through all lesson gates, most-asked chapter → most-asked section first, LESSON_NIGHT_CALLS
  (default 60). Job builder moved to `src/lib/lessons/jobs.ts` (scripts re-export it).
- Next: the teaching layer on approved lessons (2 extra explanation variants per point, fact-checked) + section traps
  from `chapter_traps`, then the class player.
- First night-job lesson: the checks first came back empty (several checker calls at once refused on the free tier);
  checker now runs one call at a time with a retry, and a lesson whose checks could not run is retried, not filed.
  Rerun: bio12-ch05-s5.5.3 (Transcription in eukaryotes) approved through all gates (5 points, worked example, trap,
  3 NEET-level checks), 8 AI calls. First lesson in the library.
- Teaching layer: `src/lib/agents/teachingLayer.ts` (+test), table `lesson_teaching` (0059). For each approved lesson,
  an everyday analogy and a step-by-step version of every point, only from the lesson's sources, each fact-checked
  (lesson.ts factCheckRequest); failed variants dropped; live when half the points keep one. Built first in each
  `/api/agent/lessons` run (2 calls).
- Class player (AI teacher phase 1): `/teach/[sectionId]` (`/class` is the teachers' class feature). Opening (asked n×
  in NEET, the section's top slip from `chapter_traps`), one point at a time with "Explain it differently" (analogy →
  steps), worked example, "where NEET students slip" (lesson trap + section misunderstandings), check one question at
  a time with instant feedback and a re-teach of the closest point on a miss; device voice (hi-IN / en-IN, free).
  Hindi via translations. "▶ Start the class" button on the lesson page. Nothing saved yet (marked in browser).
- Next: save class results into mastery/memory; link classes from Today/plan; realtime voice later.
- Class voice reads like a teacher: `src/lib/speech.ts` (+test) turns board text into speech — abbreviations letter by
  letter (D N A, h n R N A), formulas atom by atom (H 2 O), ions (Cu 2 plus), symbols and Greek letters as words,
  powers/units ("10 to the power 8 metre per second"), Roman numerals (polymerase 2), 5'-end → "5 prime end",
  e.g./i.e./Fig., steps ("Step 1."), brackets and dashes as pauses; Hindi wording too. `useTeacherVoice` picks the
  most natural device voice (Indian English / Hindi, natural/neural first), reads one sentence at a time with a lifted
  question, highlights the sentence being read; the teacher says lead-ins ("Let me explain it another way", "Question
  2", "Option A: …", "Not quite. The correct answer is option B", "Remember: …") and re-reads on wrong answers.
  "🔁 Read again" button. Still the free device voice; quality depends on the phone's voices.
- Class voice, round 2 (founder feedback): Greek names said as they sound ("factor rho" → "roe", mu, nu, phi, psi…);
  brackets read by meaning ("(hnRNA)" → "also called hnRNA", "(28S, 18S and 5.8S)" → "namely …", "(precursor of
  mRNA)" → "that is, …"; formula brackets Ca(OH)2 read straight); section numbers "5.5.3" → "5 point 5 point 3" and
  the opening says "It is section 5.5.3 of the chapter …"; points joined like a teacher ("First, … Next, … And
  finally, …"); worked steps "Step 1."; mistakes said as sentences ("A very common mistake is confusing …", "Another
  slip students make: … Remember: …"); board label "The most common mistake" instead of "NEET trap".
- Class, round 3: auto-play (the class moves on by itself after each teaching step, waits at questions), reading
  speed 0.85× / 1× / 1.2×, varied praise, end-of-class spoken recap (first sentence of every point) and "Take the class
  again", and the phone remembers voice/speed/auto-play and where the student stopped in each class. A reading that is
  cut off never triggers auto-play.
- AI teacher in the plan: `src/lib/agents/classPlan.ts` (+test), `src/lib/agent/classSessionServer.ts`, table
  `class_sessions` (0060, in data export; line_reviews source 'class').
  - Today page: "Today's class" card — a ready class in the plan's chapters (fix first, then learn), most-asked
    unfinished section; else the most-asked unfinished class; stays shown as done after finishing today.
  - End of class: answers re-marked by code on the server from the lesson's keys (browser score never trusted), saved,
    and counted for the section's NCERT lines they test (memory model; wrong → comes back in revision). Only with
    tracking consent (DPDP).
  - "Practise this section: 5 real NEET questions" after class (unseen first).
  - Not done: a class does not yet count toward the daily mission/streak (missions are tests).
- AI NCERT linking for unlinked past questions: `src/lib/agents/lineLinker.ts` (+test), `src/lib/agent/linkServer.ts`,
  `/api/agent/links`, migration 0061 (linked_by 'ai' survives the weekly loader, which replaces only 'auto';
  `question_link_tries` remembers each try). Before: in-syllabus unlinked = Botany ~175, Zoology ~131, Chemistry ~30,
  Physics ~14, plus 98 Biology without a chapter (these get the chapter of their linked line). ~314 questions of
  chapters removed from the syllabus are skipped (no NCERT lines). Code shortlist (rare shared words, own chapter
  first) → AI picks 1–3 lines or none → second AI must agree. LINK_NIGHT_CALLS default 60.
- Unsure: AI links are in the database only; the offline forecast (line tiers / asked counts) still reads the
  jsonl links. Export them into the pipeline later.
- First AI-linking runs: 40 tried, 7 linked (e.g. ship protection → "cover the surface by other metals (Sn, Zn)…",
  H2S group II → qualitative-analysis line). Most misses were 2005 questions with no chapter on topics no longer in
  NCERT (insolation, grey crescent, Pashmina, jute retting) — correctly left unlinked. Shortlist widened to 20 lines
  (own chapter 12 + whole subject 8). 428 still to try; ~180 a night at LINK_NIGHT_CALLS 60.
- AI links now feed the forecasts: `scripts/data/ai_links.py` (+test) reads `data/processed/question_lines_ai.jsonl`
  (exported weekly by `scripts/db/export_ai_links.mjs`, new step in pipeline.yml before the rebuild). Counted by
  Biology tiers (ncert_lines.py), Physics/Chemistry tiers (ncert_pc_lines.py, tiers only — the written P/C links
  file stays the word linker's), and every forecast/backtest load (line_repeat_test.load). A question the word linker
  already linked keeps only its own links (no double counting). Local full pipeline run with 9 seed links: all gates
  ok (generated data files not committed; the weekly run rebuilds them).

## 2026-11-08 — Paid models: Haiku for bulk jobs, Sonnet for lessons
- Hindi, mistake map, links, worked solutions and sheets now use the fast model (`fastLLM`, env `LLM_FAST_MODEL`);
  lesson writer, teaching layer and the diagram solver keep the main model (`LLM_MODEL`). Plan: LLM_MODEL = Sonnet 5.5,
  LLM_FAST_MODEL = Haiku 5.5 on a paid Anthropic key (~₹3,000 first tranche, then check quality, then top up).
- Night allowances raised through env only (no code): see Vercel (LESSON/TRANSLATE/TRAP/LINK_NIGHT_CALLS, NIGHT_AI_CALLS).
- Next: after the key is set, review sample lessons / Hindi / solutions; then top up. Hard spend cap = Anthropic console limit.
- Switched live to the paid Anthropic key (LLM_PROVIDER=anthropic, LLM_MODEL=claude-sonnet-5-5,
  LLM_FAST_MODEL=claude-haiku-5-5, token budget 60M; the Anthropic console limit is the hard spend cap). Cleared the
  ai_saver flag. Migration 0062: the five AI cron jobs now run all day (were 00:30–06:20 IST only); the per-job
  daily allowances still bound spend. Next: review sample lessons / Hindi / solutions, then top up.
- Unsure: Vercel preview deployments share LLM_PROVIDER/LLM_MODEL but have no ANTHROPIC_API_KEY (production only).
- Lesson checks (blind solver, strict checker, NEET-level comparison, fact check) now run on the main model (Sonnet 5.5),
  not Haiku: 0 of 6 Sonnet lessons passed with the Haiku checker (contradictory verdicts). Sonnet/Opus 5.x requests get
  at least 3000 max_tokens so adaptive thinking cannot leave an empty reply. Next: measure the pass rate.
- Lessons: the writer now proposes 6 check questions (`LESSON_CANDIDATES`); every one goes through all checks (blind
  solve, strict checker, NEET-level comparison, numbers recomputed by code) and the first 3 that pass are kept, so one
  weak question no longer kills a lesson. The bar for each kept question is unchanged. A candidate whose numbers do not
  recompute is dropped when 3 good ones remain. Fewer than 3 passing → the lesson stays draft and gets its one rewrite
  as before. Reason: 0 of 7 lessons passed when all 3 had to clear "NEET level" (a section is narrow). Next: pass rate.
- Lesson calls timed out at the default 25 s after the 6-question change (and one reply was cut off): lesson writer now
  has maxTokens 10000 and a 150 s timeout, the lesson checks 90 s (the route allows 300 s).
- Lesson job at full speed: each 10-minute run now writes up to 6 lessons and up to 6 teaching layers side by side
  (LESSON_PARALLEL, default 6; was one step per run, about 3 lessons an hour, now up to about 36). `nextSections(n)` picks
  distinct sections, `buildNextTeachingLayers(n)` the layers. Allowance LESSON_NIGHT_CALLS raised to 6000 in Vercel; the
  Anthropic console spend limit is the real stop. Measured cost per finished lesson with Sonnet checks: roughly
  US$0.20–0.30 (₹17–25), so the full 1,115 lessons are about ₹20,000+, not ₹8,500 (that assumed Haiku checks).
- LESSON_PARALLEL set to 2 in Vercel (about 12 lessons an hour, about ₹250 an hour) so the first ₹3,000 lasts about 12 hours and quality can be reviewed before topping up.
- LESSON_PARALLEL set to 6 (max speed, about 36 lessons an hour) on the founder's request; the first ₹3,000 lasts about 4–5 hours.
- LESSON_PARALLEL back to 1: at 6 in parallel only 1 of 6 attempts per run was approved (13:38, 13:48), so cost per live lesson was about 5x the estimate. Main rejection causes: 'point N not supported' (the trap's 'students mix up' framing is not in the NCERT text) and 'below NEET level' on thin sections. Next: state the trap as a fact, skip or merge thin sections; then speed up again.
- Lesson prompt improved WITHOUT loosening any check: the trap is written as plain facts ("X is …, not …"; no claims about
  what students think, which no NCERT line can support), teaching points state only what the sources say, and check
  questions must have believable wrong options and avoid one-step recall. Checks (blind solver, strict checker, NEET-level
  comparison, fact check, recomputed numbers) unchanged. Lessons rejected before 08:45Z today are written again
  (RETRY_REJECTED_BEFORE in lessonServer.ts). Data: thin sections are NOT the cause (median NCERT text 2.5k chars for
  both approved and rejected); 3 of the last 5 rejects failed only on the trap/fact line.

## 2026-11-08 — Lessons: mistake map as a source, and a more interactive teacher
- Mistake map kept and made verifiable: the section's misconceptions (real NEET wrong options, `sectionMisconceptions`) are now a numbered lesson source (`kind: "slips"`, shown as "Mistake map"). The trap may say "NEET tests this confusion: …" only by citing it; the checker still fact-checks the trap against the sources, so no check was loosened. (`lesson.ts`, `lessons/jobs.ts`, lesson page label.)
- Teaching layer `teach-v2`: besides analogy and steps the writer adds `ask` (think-first question `question || answer`, class shows "Think first" + "Show answer") and `memory` (short memory trick). Same fact check as before; a memory trick or answer that adds a fact is dropped. Old v1 layers keep working until v2 passes; a failed v2 never replaces an approved layer. Hindi: a translation that loses the `||` separator hides the question (falls back silently).
- Next: v2 layers are built by the job for all approved lessons (1 writer + 1 check call each, small cost). Not unsure: voice does not read the think-first box yet (could add).
- Tests 716, typecheck, build, migrations pass.
- 2026-11-08 (later): the teacher's voice now reads the think-first question ("Think first. …") and, for points that have one, auto-play waits so the student can think and press "Show answer".
- 2026-11-08 (15:05 IST): fix — the teach-v2 layer writer hit the default 25 s timeout (longer output); `timeoutMs: 150_000` set. Found from the 14:58 run ("layer stopped: 504 timeout after 25000 ms").

## 2026-11-08 (evening) — why lessons were rejected, and the fix (no check loosened)
- Causes in the stored drafts: (1) about 3 in 4 recent rejects were "no JSON" — the writer's reply was cut at a JSON syntax slip, mostly physics formulas with a lone backslash (\alpha, \Delta) or a raw line break in a string; (2) the rest were check questions judged "below NEET level" (recall of an intro sentence, one flatly false statement in (a)(b)(c), stems saying "the section").
- Fix: `extractJson` repairs only those two syntax slips (`repairJsonStrings`; words untouched; still throws on real garbage) and the writer prompt now forbids LaTeX/backslashes and line breaks in strings, requires stand-alone stems, reasoning questions for descriptive sections, and plausible (a)(b)(c) statements. Blind solver, strict verifier, NEET-level comparison, fact check, citations: unchanged.
- Next: watch the pass rate (auto-check scheduled); speed stays 1.
- Rejected sections are retried once more with the fixed writer (RETRY_REJECTED_BEFORE moved to 2026-11-08T13:20Z).
- 2026-11-08 (night) BUG FIX: a rewritten lesson kept its old `created_at` (upsert), so a rejected section still looked "not tried" and the job picked the same section (phy12-ch03-s3.1) every run — 16 wasted attempts after the writer fix. The save now stamps `created_at = now`, so each section is tried once per retry round. Found by the automatic check (0 of 16 passed, same section every run). Cost of the loop: ~16 failed lesson attempts.
- 2026-11-08 (21:55 IST) Why slow: (1) the job starts one section per 10 min and finishes in under 2 min, so it idles ~80% of the time; (2) pass rate ~25%, nearly all rejects "below NEET level" — physics sections were compared with numerical real questions but the writer wrote recall. Fix: writer prompt now requires a difficulty ladder (4 of 6 candidates two-step, numerical with slip-based wrong options when a formula is in the sources, 2 built on the mistake map and its named wrong option) and the rewrite message tells it to replace each "below NEET level" question with a harder two-step one. No check loosened. LESSON_PARALLEL 1 → 2 (cost per lesson unchanged, faster spend); auto-check reverts to 1 if fewer than 1 in 3 of 8+ attempts pass.

## 2026-11-09 — AI jobs paused (budget), free product work started
- Paused (pg_cron `active=false`, nothing deleted): solutions-at-night (4), diagrams-at-night (5), translate-at-night (8), traps-at-night (9), lessons-at-night (10), links-at-night (11). Reason: Anthropic budget ~₹3,000 estimated used (~$33.5). Resume: `select cron.alter_job(job_id := <id>, active := true)`; lessons first. Student chat/doubts share the key and stop when the limit is reached. At the pause: 78 lessons ready, 77 teach-v2 layers, 0 chapters complete, LESSON_PARALLEL=3, pass rate ~51%.
- Personal class opening (free, no AI): `classOpening.ts` reads the student's own past answers on this section's questions (latest answer per question, skips no-key/BONUS) and the opening says "You have tried N questions from this section and missed W. Today we fix exactly that." (or a revision line when all correct, ≥2 tried). English + Hindi; nothing said when there is no history. Tests added (719 pass).
- Next free work: ask-a-doubt during class, quick questions in class, NCERT figures on the board. Next paid work when funded: resume lessons first, finish whole chapters before spreading; fix the solutions writer (rejects ~97%) before turning it on.
- 2026-11-09 Ask a doubt during class: button "Ask a doubt" under the board (`ClassDoubt.tsx`); while the box is open the teacher's voice stops and auto-play waits. The question goes through `classDoubtAction` → the existing `askAction` (same grounded NCERT tutor, citations, daily doubt allowance, parental-consent rule) with the section title prepended so short questions are answered for this section. English + Hindi strings. Needs the paid key to answer (shows "busy/off" otherwise) — untested with a live key because the budget is spent. Not unsure about the code path; unsure only of answer quality on real doubts.
- 2026-11-09 Quick questions during class (free, no AI): each of the lesson's check questions is now asked right after the teaching point it is about (`classPlan.pointOf`: most shared content words; spread evenly for Hindi), instead of all at the end. A wrong answer already re-teaches that point (explanation + analogy/steps). The end screen still shows the score and nothing is asked twice; scoring/saving unchanged (question index kept). 721 tests pass. Not done: asking the same question again after a wrong answer. Next: NCERT figures on the board (data exists: data/processed/ncert_figures*.json*; coverage per section not yet checked).
- 2026-11-09 Class: (1) after a wrong quick-question answer the student can "Try once more" (second pick only helps memory; the first answer is what is scored and saved); (2) the end screen has "Next class: <section>" linking to the next section (printed order, 5.2 before 5.10) of the chapter that already has an approved lesson (`classPlan.nextClass`). English + Hindi. 722 tests, typecheck, build, migrations pass. Untested on a real phone.
- 2026-11-09 NCERT figures on the class board (free, no AI): the figure a teaching point's cited NCERT text refers to ("Figure 5.3", "Fig. 5.3") is shown under that point with its NCERT caption; each figure once, only if the chapter's figure list (`data/processed/ncert_figures.json`, images in `/ncert-fig/`) has it. `classPlan.figureRefs/figuresForPoints` (tested). Data check: 45 of the 79 ready lessons cite a figure in their NCERT sources. Todays-class card already existed; class misses already feed line mastery (so not duplicated into the notebook). 724 tests. Not checked on a phone.
- 2026-11-09 Solutions writer fixed (not yet run: the job is paused for budget). Data: 143 worked solutions live (132 calculation, 11 concept); failures 509 concept (280 "NCERT passages do not support the key", 229 "second check did not agree") vs ~120 calculation. Cause (same pattern as the lesson checker on 8 Nov): concept writer and checker ran on the small model. Changes: concept writer + checker now use the main model (`budgetedLLM(..., getLLM())`), prompt lets the writer explain from any passage that states the fact (refuse only if none does; statement-by-statement is fine), CHECKS_VERSION 3 retries earlier concept failures once ("code got (X), official key is (Y)" still never retried), and a guard stops a run when fewer than 1 in 4 concept attempts (min 8) pass (`lowYield`). Calculation unchanged (code proves it). Untested live: when funded, resume solutions-at-night (jobid 4) AFTER lessons and watch the first run's pass rate; expected cost about 1 cent per concept question on the main model, so all ~3,300 remaining P/C questions would be roughly ₹2,000–3,000 if most pass. 725 tests.
- 2026-11-09 COST CUT (no check loosened). Where ~$33.5 (~₹2,850) went: lesson writer $23.7 + lesson checks $9.4; 33 of 66 attempts were rejected (half the spend produced nothing); the writer billed ~4,000 output tokens per call for a ~920-token lesson because Claude 5.x "thinks" first and thinking is billed as output. About ₹36 per finished lesson. Changes: (1) `LLMRequest.noThinking` (llm.ts) sends `thinking: disabled` for 5.x models, with one retry on default thinking if the API refuses (tested); (2) lesson FIRST DRAFT and teaching-layer writer use it (the rewrite after a failed check, the solver, verifier, level check and fact check keep thinking, so the gate is as strict as before); (3) yield guard in lessonServer: if fewer than 3 of the last 12 lessons passed and the last one was under an hour ago, the run is skipped (a bad prompt/model change can no longer burn money on rejects). Expected: writer output down ~60% → roughly ₹36 → ₹22–25 per lesson IF the pass rate holds. Untested live (balance empty, jobs still paused): when funded resume lessons-at-night (job 10) and compare pass rate and cost per approved lesson with the previous ~51%; if pass rate drops below ~40% remove `noThinking` from `buildLesson`'s first draft. Next idea if still too costly: run the level check first and skip the other 3 checks when it fails.
- 2026-11-09 LIVE CLASS upgrade (free, no AI): (1) Class library `/teach`: every ready class by subject/chapter in printed order, finished ones ticked; linked from Today ("All classes"), the AI Read hub tile and the class list. (2) Doubts by voice: 🎤 Speak in the doubt box (browser speech recognition, English-India or Hindi) asks at once; "✋ Raise hand" opens the box already listening; the teacher reads the answer aloud (first 8 sentences) and says "back to class" and resumes where she was. (3) Answer quick questions by voice ("option B", "दूसरा", "3"; `voiceInput.spokenOption`, tested). (4) Think-first is now real: with voice on, the teacher asks, waits 7 s (THINK_MS), gives the answer, then teaches; the point text stays hidden until the answer (button "Show answer" for text mode). Auto-play now continues after a think-first point. Needs a phone to test: speech recognition works in Chrome/Android/Safari, not Firefox (typing remains); the doubt answer still needs the paid key. 729 tests, typecheck, build, migrations pass. Next idea: hands-free mode (auto-listen after the teacher reads a question), teacher "any doubt?" pause after each point.
- 2026-11-09 CLASS SCHEDULE (free, no AI). `/teach` is now the student's class timetable: progress (N of M classes done), "Today's classes" (CLASSES_PER_DAY = 2 in `config/content.ts`) with one "Start class" button (then "Start next class"; when today's are done, "Take tomorrow's class now"), the next 6 days by date, "How your classes run", and the full class list folded below. Order (`agents/classPlan.buildSchedule`, tested): each subject has its own sequence — a begun chapter is finished first, then the plan's weak chapters, then this week's, then NCERT book order; sections in printed order (5.2 before 5.10); days take turns across Physics/Chemistry/Botany/Zoology. Classes finished today stay on today's list with their score. Today page's class card uses the same schedule (`todayClass`), links "Your class schedule". In class: stage label + step count (Introduction / Teaching / Quick question / Worked example / Common mistakes / Summary), an agenda with estimated minutes on the opening board, end screen "Next class" = next in the timetable (or "Today's classes are done ✓ Next in your schedule: …") and "Back to my schedule". Unsure: 2 classes a day may be too few/many — change CLASSES_PER_DAY; without tracking consent nothing is marked done, so the schedule does not advance for those students (by design, DPDP).
- 2026-11-09 FIX (founder's phone screenshots): in the Android app the class had no voice bar (Read again / speed / Auto-play / voice) and no microphone, because Android WebViews have no `speechSynthesis` or `SpeechRecognition`. Fix: `src/lib/nativeVoice.ts` uses the app shell's native plugins (`@capacitor-community/text-to-speech` 6.1, `@capacitor-community/speech-recognition` 7.0, added to mobile/package.json) when the web ones are missing; `useTeacherVoice` and `useListen` pick web or native after load (also removes a server/phone first-render mismatch). The APK build adds RECORD_AUDIO and Android 11+ `<queries>` for TTS/recognition engines (`mobile/scripts/add_deeplink.py`). Needs the NEW test APK installed (the old one has no plugins, so it still shows no voice). Unsure: Hindi voice depends on the phone having Google's Hindi TTS voice; untested on a real phone.
- 2026-11-09 RAISE HAND like an online class/meeting (`teach/[sectionId]/RaiseHand.tsx`): ✋ → hand shown raised (amber panel, "Lower hand"); the teacher finishes the sentence she is reading (`useTeacherVoice.finishSentence`), calls on the student ("Yes <first name>, I see your hand. Go ahead, I'm listening.") and the microphone opens (live words shown, "Done speaking"). What was said is understood by plain code first (`voiceInput.classifyUtterance`, English/Hindi/Hinglish, tested): repeat → re-reads; "not clear / samajh nahi aaya" → explains the point another way (analogy/steps); slower/faster → speed; wait → class paused until Continue; next; nothing. ONLY a real subject doubt calls the NCERT tutor (one AI call): "Good question, let me check the NCERT", answer shown with NCERT sources and read aloud, then "Is your doubt clear now?" (voice yes/no or buttons); "no" → ask again in other words (2 doubts max, then "ask on the Ask page after class"). Not heard → asks once more, then continues. The class holds (no auto-play, no reading) while the hand is up and re-reads the current step when it comes down. No microphone (e.g. Firefox) → the typed doubt box. Also fixed CI: `npm run lint` had been failing since before today (WelcomeSteps made a component during render) plus new React-effect lint in the class files. Untested on a real phone; the tutor answer needs the paid key.
- 2026-11-09 FIX (founder: raise hand did not listen in the Android app). Cause: the app's WebView defines `webkitSpeechRecognition`, so `useListen` chose the web engine, which does not work inside an app (mic "opens", nothing is heard). Now the phone's native recognition (Capacitor plugin) is chosen first whenever the app has it; same for the teacher's voice (native TTS first). Native listening: permission asked once; if Android's recognizer is busy right after the teacher speaks it waits 0.6 s and tries again; a 20 s safety timeout; "no match"/timeout → "Sorry, I couldn't hear you" and one more try; any other error is shown in the hand panel ("mic: …") so it can be read off the phone. Website-only change: the installed APK picks it up (no new APK). Still untested on a real phone by me.
- 2026-11-09 $20 PLAN (founder has $20 Anthropic credit). `LESSON_FOCUS_CHAPTERS` (lessonServer.nextSections): comma-separated chapter ids, in order; when set the lesson job finishes only those chapters. Set in Vercel: bio12-ch04 (5 left), bio12-ch09 (5), bio11-ch08 (8), phy12-ch14 (7), phy12-ch03 (10) = 35 sections ≈ $10–11 at ~$0.30 each (estimate after the thinking cut). Spend guard: LLM_PRICE_IN/OUT_USD_PER_M = 2/10 and LLM_MONTHLY_BUDGET_USD = 70 (November already shows ~$54.6 at Sonnet prices — an overcount because Haiku calls are priced as Sonnet), so budgeted jobs stop after ~$15 more and ~$5 stays for students' doubts. Jobs still paused: start with lessons-at-night (job 10) only when the founder says go; first night = probe, compare cost per approved lesson and pass rate. Chemistry left out (Chemical Bonding has 19 sections left, ~$6): next top-up.

## 2026-11-19 — New domain infinitemindai.live
- App URLs, push subject, support address, Capacitor server URL and docs moved from infinitmindai.co.in to
  infinitemindai.live (www is primary; apex and the old domain redirect with 308 in Vercel). Migrations unchanged.
- Android allowNavigation keeps the old domain so installed copies can follow the redirect; a new build is still needed.
- Next: Supabase Site URL/redirects, Resend domain + EMAIL_FROM + Supabase SMTP sender, Razorpay webhook URL,
  admin@/info@ mailboxes on the new domain. Unsure: migrations 0044–0061 call the app by the old URL (pg_cron);
  they keep working through the redirect only if the cron HTTP call follows redirects - check the next cron runs.

## 2026-11-19 — Next.js 16.4.2 → 16.4.6 (security)
- The build flagged a known vulnerability in 16.4.2. Upgraded next and eslint-config-next to 16.4.6 (pinned).
  Typecheck, 738 tests, lint and build pass; the build no longer warns. Also: Razorpay webhook must use the www URL.

## 2026-11-19 — Android: API 36 + Play Store bundle workflow
- `mobile/scripts/release_config.py` (run after `cap add android`): compile/target SDK 36 (Play requirement), Android
  Gradle Plugin 8.10.1, versionCode = run number, release signing from env when a keystore is given.
- Test APK workflow uses it too; new `.github/workflows/android-release.yml` builds a signed .aab (manual run, private
  artifact). Steps for the upload key and secrets: `docs/PLAY_STORE.md`.
- Unsure: AGP 8.10.1 with Gradle 8.11.1 and Capacitor 7 plugins on API 36 - checked by the CI build.
- 2026-11-19 later: first signed Play bundle built (run 44502994386, versionCode 8, API 36, artifact
  InfiniteMind-AI-play-bundle-8, kept until 2026-12-19). Secrets fixes: key text must be the Notepad copy (~3,600 chars);
  the workflow now strips spaces/line breaks around the key and the alias. Next: Play Console (Organization, D-U-N-S for
  Parkease Breakthrough Venture Pvt Ltd), upload to closed testing; company name + address on privacy/terms pages.

## 2026-11-19 — Company named on the legal pages
- `src/config/legal.ts` `COMPANY` (name, CIN from the Certificate of Incorporation; address empty until the founder sends it)
  and `companyLine()`. Terms "Who we are", Contact "Company", and a new first section of the privacy notice (English and
  Hindi: who is responsible for the data - the DPDP "data fiduciary"). PAN/TAN are not shown. Legal date and
  PRIVACY_NOTICE_VERSION moved to 2026-11-19 (stored with parent consent records; asks nobody to consent again).
- Next: add the registered office address to `COMPANY.address`  Unsure: a lawyer should still
  read the notice and terms before live payments.
- Registered office added to `COMPANY.address` from the certificate (Vill-Bhadaura, Tola-Puran, Chak Panch-Bhadaura,
  Mashaurhi, Masaurhi, Patna - 804452, Bihar; spelling as printed). Shown on terms, contact and the privacy notice.

## 2026-11-19 (address shortened)
- `COMPANY.address` in `src/config/legal.ts` is now just "Patna, Bihar" (founder's request); the full registered address stays on the certificate. Next: deploy. Unsure: nothing.

## 2026-11-20 (social links)
- Added `SOCIAL_LINKS` (Instagram infinitemind.team05, X infinitemind_ai) in `src/config/legal.ts`; "Follow us" links show on terms, refund and contact pages (`LegalView`). Next: add Facebook when its Page exists; privacy page has its own layout and was not changed. Unsure: nothing.

## 2026-11-20 (follow links on home page)
- Home page now has a "Follow us" row with Instagram and X logos under the hero (from `SOCIAL_LINKS`). Next: check on the live site after deploy. Unsure: nothing.

## 2026-11-20 (follow row on sign-in and sign-up)
- Shared `FollowUs` component (`src/app/FollowUs.tsx`) now used on the home, sign-in and sign-up pages. Next: confirm on live site. Unsure: nothing.

## 2026-11-20 (follow row removed from home)
- Follow us row removed from the home page; it stays on sign-in and sign-up only (as requested). Next: confirm live. Unsure: nothing.

## 2026-11-20 (follow row back on home page)
- Founder asked to show the Follow us row on the home page again, alongside sign-in and sign-up. Next: confirm live. Unsure: nothing.

## 2026-11-23 (link-preview metadata)
- Open Graph and Twitter card metadata in `src/app/layout.tsx` (metadataBase https://infinitemindai.live); 1200x630 image at `public/og-image.png`. Favicon already present (`src/app/icon.svg`).
- Unsure: the description copy says "No ads" and "Free beta for NEET 2027"; the app has paid plans (plus, pro) in `src/config/plans.ts`, so the founder should confirm these claims before sharing.

## 2026-11-23 (investor-ready link preview, same approach as Corella)
- `public/og-image.png` redesigned as a product card (brand mark, headline, Vikram Sir explaining a sample question, "Example" label), rendered from HTML with Playwright at 1200x630, ~44 KB.
- `layout.tsx`: one `OG_IMAGE` object (absolute URL, secure_url, type, width/height, descriptive alt) used by Open Graph and Twitter; `applicationName`; `src/app/favicon.ico` added (from the app icon).
- Unsure: description still says "No ads" and "Free beta for NEET 2027" while Plus/Pro plans exist; founder to confirm.
- Same day: link preview image redone in InfiniteMind's own colours (white background, Signal blue #3A5BFF, mint #14B89A, deep ink #0E1440) with the same product-card layout; ~155 KB, no colour banding.
- Same day: OG image URL versioned (`/og-image.png?v=3`) so WhatsApp/LinkedIn fetch the new brand-colour image instead of their cached one. Bump `v` whenever the image changes.

## 2026-12-30 — JEE Main added (stage 1: foundation)
Founder decision: expand to IIT-JEE. JEE Main first; questions from official NTA past papers + keys only (founder will
upload them); the student picks NEET or JEE at signup.
- Database restored (it had been auto-paused); Corella's Supabase project paused to free the slot.
- Migration 0064: Mathematics subject + 27 rationalised NCERT Maths chapters (`mat11-chNN`, `mat12-chNN`; Linear
  Inequalities and Linear Programming marked out of the JEE Main syllabus); `profiles.exam` and `questions.exam`
  ('neet' default, 'jee-main'); numerical-value keys in `questions.answer_numeric` ('5', '5|6' or '2.4..2.6');
  `responses.numeric_answer`; target_score now 1–720 (checked per exam in the app).
- Migration 0065: students read approved questions of their own exam only (`my_exam()` in the RLS policy).
- `neetPattern.ts`: `ExamId`, `JEE_MAIN_PATTERN` (3 × (20 MCQ + 5 numerical), +4/−1/0, 300 marks, 180 min;
  verifiedFor null until checked against the NTA bulletin), `EXAM_SUBJECTS`, `EXAM_MAX_SCORE`, `EXAM_NAMES`.
- Marker: numerical-value questions marked deterministically (`src/lib/numericAnswer.ts`), with tests.
- NEET server jobs that list questions now filter `exam = 'neet'`, so JEE Physics/Chemistry never enter NEET
  forecasts, missions, generation or tests.
- Next (stage 2): exam choice at signup/settings, exam-aware subject lists and test builder, numerical answer box in
  the player and saving `numeric_answer`; stage 3: import JEE Main papers + keys. Unsure: `in_current_syllabus` of
  Physics/Chemistry chapters is NEET's; JEE needs its own flag when the JEE syllabus is mapped.

## 2026-12-30 — JEE Main stage 2: exam choice, JEE home, builder, numerical answers
- Migration 0066: students may insert/update `profiles.exam`, write `responses.numeric_answer`, read `questions.exam`.
- Signup (`/onboarding`) asks "Which exam?" (NEET UG / JEE Main) first; target year and target score follow the exam
  (JEE 30–300, `TARGET_RANGE` in `src/lib/goal.ts`). Profile lets a student change the exam; the target score is
  cleared when the exam changes.
- `/today` for a JEE student shows `JeeHome` (subjects, pattern, tests, doubts); the NEET day plan stays NEET-only.
- Test builder (`src/lib/tests/builder.ts`) takes the exam: JEE chapters (Physics, Chemistry, Maths), JEE questions
  only, keys may be numerical; the JEE mock is the full 75-question paper (`JEE_MAIN_PATTERN`, now in `PATTERNS`).
- Player: a question with no options shows a number box (also in the OMR view); typed answers are saved in
  `numeric_answer`, kept offline, count as answered in the palette, and are marked by the Marker.
- Tests: `src/lib/jeeStudent.test.ts`. Next: stage 3 (import JEE Main papers + NTA keys). Unsure: NEET-only pages
  (Plan, Progress, NCERT, forecasts) still show NEET content to a JEE student; JEE versions come after questions exist.

## 2026-12-30 — JEE Main stage 3: official papers imported
- Sources (all official): NTA site question papers (25 readable JEE Main B.Tech shifts: 1 Feb 2024 S2, Jan + Apr 2025,
  Apr 2026) and NTA final keys (2024 S1, 2025 S1/S2, 2026 S2). One file NTA labels "JEE Main 2018" is really 24 Jan 2025 S2.
- 1,643 questions live (Maths, Physics, Chemistry), shown as NTA's own pictures (English, Hindi where NTA printed it);
  answers joined by NTA question ID; 4 dropped questions = bonus; two-answer keys kept. Not one answer guessed.
- Left out: 22 Jan 2025 S1 (file corrupt at NTA), most of 28 Jan 2025 S2 and 4 Apr 2025 S1 (option IDs / pictures missing in
  NTA's file), questions with only a Hindi picture, or without a key.
- Migration 0067: `questions.picture_only`, `diagram_path_hi`, `tests.exam`. Loader: `supabase/data/jee_main_papers.sql`.
  Pipeline: `scripts/extract/jee/` (README). Pictures: `public/jee/` (~39 MB).
- JEE pattern now verified against the NTA 2026 bulletin (Maths, Physics, Chemistry order; +4/−1 both sections). New pattern
  `jee-main-2024` (Section B: any 5 of 10). JEE mock = 20 options + 5 numerical per subject. Report shows typed answers.
- Chapter tags: model/rules + ~600 read by hand from OCR text; wrong tags possible in a few, they never affect marks.
- JEE Advanced / IIT-JEE papers 2007–2026 are on jeeadv.ac.in (40 PDFs, downloaded, not imported: needs multi-correct and partial
  marking). No official source found online for 1988–2006 IIT-JEE, AIEEE 2002–2012 or JEE Main 2013–2023 papers.
- Next: AI explanations for picture questions (needs checked transcription, rule 1), JEE plan/progress pages, JEE Advanced.
- Checked in a phone-width browser after import and fixed: the picture stretched the test page sideways (option D hidden), the
  subject name showed as "mathematics", and the OMR sheet was offered for JEE (a computer test). Loader run: 1,643 questions, 19 full papers as tests.

## 2026-12-30 — IIT-JEE / JEE Advanced 2007–2026 added (2,116 questions, 38 papers)
- Papers from jeeadv.ac.in. Answers: printed by IIT in the 2007–2017, 2025, 2026 files; IIT's own key PDFs for 2018–2022 and 2024
  (no longer on jeeadv.ac.in, fetched from education sites; details and checks in `scripts/extract/jee_advanced/README.md`).
- New: questions with one or more correct options (tick boxes), partial marks, marks per question for each year (migration 0068).
- Left out: 2023 (no key could be fetched), matrix-match questions 2007–2015, 2007 questions whose passage is missing in IIT's file, one damaged
  print, two questions with "zero marks to all". 16 "marks to all" questions are bonus.
- Unsure: 2018 keys may predate IIT's last corrections; marks for 2007–2015 follow the published schemes (not printed in the files);
  partial marks of 2010 not modelled; 737 questions have no chapter tag (only confident tags are kept).
- Loader: `supabase/data/jee_advanced_papers.sql`. JEE Advanced questions are used in past papers only, not in the JEE Main mock builder.

## 2026-12-30 — JEE students get their own Plan, Progress and NCERT pages
- `src/lib/jee/progress.ts` (pure, tested): chapter weight = official JEE Main questions of that chapter in the app; plan = 6 days with one chapter per
  subject (often asked × still wrong first) + a full paper; progress = average of the last 3 full JEE Main papers out of 300 (not a forecast),
  subjects, weakest chapters (3+ questions seen), last tests. JEE Advanced results count for subjects and chapters, not for the 300 average.
- Today shows the day's chapters. NCERT page: JEE chapters with question counts, NCERT book links (Mathematics added), Physics/Chemistry search and lessons.
- NEET-only pages (predict, coverage, mock, colleges, calendar, cards, welcome, notebook, read-first, paragraphs) send JEE students to a JEE page.
- Not there yet: Mathematics in the tutor, search and lessons; JEE Advanced as its own goal; mistakes notebook for picture questions.
- Unsure: ncert.nic.in is not reachable from the build machine, so the Mathematics PDF links follow NCERT's file naming but were not opened.

## 2026-12-30 — Mathematics in the doubt tutor (JEE students)

- New `src/lib/agents/mathsDoubt.ts`. A JEE student's typed or photographed doubt is first sorted (maths / science / other).
  Science goes to the NCERT tutor as before. A maths problem is solved twice, separately; code compares the two final answers
  (numbers, formulas by substitution, antiderivatives up to a constant, intervals, options) and shows the steps only when they
  agree, otherwise "could not confirm". Concept questions are explained, then must pass a strict AI check.
- The steps themselves are not checked line by line, and the page says so. Answers say "written by AI, not from NCERT" and link
  to practice questions and the NCERT chapter PDF. JEE students can type up to 1,500 characters, with options.
- `safeMath.evaluate` has a `maths` option (inverse trig, sec/cosec/cot, factorial); the science solvers do not use it.
- Free plan: the fast model solves, the main model checks. NEET behaviour is unchanged. No migration.
- Not covered: guided (Socratic) questions in maths (the page says so), follow-up questions after a maths doubt, matrices and
  answers in factorials of a letter (come out as "could not confirm").
- Unsure: not tried with the live AI model (no key here). To watch: how often "maths doubt unverified" appears in the server
  log, and answer time (two solves run together, up to about 50 s).

## 2026-12-30 — AI provider can be OpenRouter (founder decision)

- Founder's test of the maths tutor failed: Anthropic answers 401 "invalid x-api-key". Last successful AI call: 8 Dec 2026, so all AI
  features were down since about then. Founder chose OpenRouter instead of a new Anthropic key.
- `LLM_PROVIDER=openrouter` + `OPENROUTER_API_KEY`: Claude through OpenRouter's Anthropic-format endpoint. LLM_MODEL and
  LLM_FAST_MODEL stay as they are (names converted in `openRouterModel`). Requests ask for providers that do not collect data.
- The "out of credit" alert also recognises OpenRouter's 402. A rejected key (401) still has no alert of its own.
- Next: founder adds the key in Vercel and redeploys; then check a real answer. Not yet tried with a real key.

## 2026-12-30 — Free test mode for OpenRouter (founder decision: free model for testing only)

- The OpenRouter account has no credit (402). `OPENROUTER_TEST_MODEL` (z-ai/glm-5.3:free) sends every AI call to one free model;
  only `OPENROUTER_TEST_EMAILS` may use AI, everyone else sees "AI is off", and background jobs make no AI calls.
- Prompt data collection stays denied. Limits: 50 requests a day for the whole account; no photo reading expected (text model).
- **Before launch:** add credit, delete OPENROUTER_TEST_MODEL in Vercel and redeploy; Claude then comes back for all students.

## 2026-12-30 — Test mode: two free models for tough maths

- GLM-5.3:free alone was a poor choice (9-49 tokens/s, up to 35 s to start, 60-84% uptime; thinking cannot be switched off): it would
  have hit the app's time limits. Now `OPENROUTER_TEST_MODEL` = google/gemma-4-31b-it:free (99.9% uptime, reads images) for everything,
  and `OPENROUTER_TEST_TOUGH_MODEL` = z-ai/glm-5.3:free solves maths alongside it.
- Maths: when the first two solves disagree, the third (other model) decides only if it equals one of them (`tieLlm`). Not used with Claude.
- Test mode has longer time limits (230 s; /ask maxDuration 300). 4 requests per maths problem, so about 12 a day on the free limit.
- Google keeps Gemma prompts 55 days (not for training); acceptable only because the founder's account alone uses test mode.
- Not yet tried live.

## 2026-12-30 — Test mode: free models take over from each other

- Founder's live try failed: Gemma's shared free pool answered 429. `OPENROUTER_TEST_MODEL` is now a list; `freeModelChain` moves a refused
  call to the next free model (then GLM) and leaves the full one alone for a minute. "[llm] free model … refused" in the log shows it.
- NVIDIA's free models store and may train on prompts: only for the founder's own test account.

## 2026-12-30 — JEE gets the same daily system as NEET

- Daily mission for JEE students (`src/lib/jee/mission.ts`, pure and tested; `missionServer.ts`): 15 official questions, one chapter per subject
  (often asked × still wrong), due mistakes back, review days, a full 75-question paper every 7 days (every 4 days in the last 30). No AI.
- New JEE versions of Today, likely score (range out of 300, `predictSections`), high-probability chapters, weekly all-India mock (migration
  0069: one per exam and week), mistake notebook with NTA/IIT pictures, revision cards (Physics/Chemistry), exam calendar, mock post-mortem, reminders.
- Bugs fixed: the morning job made NEET missions for JEE students; mistake revision and weak-chapter practice searched NEET questions only; the NEET
  coordinator ran after JEE chapter tests.
- High-probability check: the 8 most asked chapters of 2024–25 per subject brought 57% (Chemistry), 56% (Maths), 40% (Physics) of the 2026 questions.
- JEE Main 2027 Session 1 (22–24, 28–30 Jan) comes from news reports of NTA's calendar (nta.ac.in not reachable here); one site lists other dates. Session 2
  and Advanced are shown as "usual time". Dates: `src/config/jeeDates.ts`.
- Not there yet: colleges/rank for JEE (needs official JoSAA cut-offs), Maths lessons, AI explanations of picture questions, welcome tour, JEE goal
  plan with checkpoints, JEE Advanced as its own goal. Not tried from a signed-in account yet.

## 2026-12-30 — First JEE mission from a real account: checked and corrected

- Founder's warm-up (15 questions, 3 right, 0/60): all 15 marks agree with the official keys; subjects, time and "21 more questions" are right; the
  weekly JEE mock was made with 25 + 25 + 25 questions (5 numerical each). No server errors.
- Fixed: **exam dates** (NTA's revised calendar: Session 1 = 20–24 and 28 Jan, Session 2 = 2–7 Apr; Advanced = 23 May); report footer said keys were
  unchecked (NEET text) on short JEE tests; "read the NCERT passage below" where there is none; "Good time control" after many 5-second
  guesses (NEET too); subject order now as in the paper.

## 2026-12-30 — College predictor for JEE (/colleges)

- Official JoSAA closing ranks, downloaded from josaa.admissions.nic.in (final rounds 2026, 2025, 2024): `scripts/extract/josaa_ranks.py`
  (fetch / build / check) → `data/processed/josaa_closing.json`, 12,460 seat groups at 135 institutes. Logic: `src/lib/admissions/josaa.ts` (pure, tested).
- Student gives JEE Main or JEE Advanced rank (or an NTA percentile: rank ≈ share above × 15,38,468 candidates of 2026), category and category
  rank, state of Class 12, seat pool. Home-state, Goa, Srinagar and union-territory rules follow the JoSAA business rules 2026.
- Four chance labels, tested by using 2024 + 2025 for 2026: very likely 98%, good 86%, possible 57–61%, difficult 34–38% got the seat; the page shows
  95 / 85 / 55 / 30. PwD seats are less steady and are shown one label lower.
- Sent with a form post: rank, category and disability are not saved and not in the address. NEET page unchanged.
- Not included: B.Arch / B.Plan / B.Des, state counselling, CSAB rounds, marks → percentile (NTA publishes no table).
- Each summer: add the new year to ROUNDS, run fetch, build, check, and update the candidate count.

## 2026-12-31: college predictor, the four gaps of the first version

- **Architecture, Planning, Design:** now in the JoSAA data (12,759 seat groups). B.Arch outside the IITs is compared only with the JEE Main
  Paper 2A rank, B.Planning with Paper 2B, IIT B.Arch with JEE Advanced (plus AAT, said on the page), B.Des with Paper 1. The backtest was much weaker
  for Paper 2 (80 / 46 / 23 / 11%), so its labels go one step down and show their own percentages.
- **Other counselling** (`scripts/extract/state_ranks.py` → `data/processed/state_closing.json`, `src/lib/admissions/otherSeats.ts`): CSAB special
  round 2 (2026), JAC Delhi round 4 (2026), MP DTE round 2 (2026), Odisha OJEE (2025), Bihar UGEAC round 2 (2026). All official files. Bihar uses its own
  UGEAC merit rank, so the student types that rank. 2025 → 2026 test, lowest of CSAB, Delhi and MP: 88 / 65 / 30% (shown as 85 / 60 / 30). Odisha and
  Bihar have only one year, and the page says "not tested". Other states: a line on how they fill seats (`src/config/stateCounselling.ts`).
- **Percentile → rank:** a range, from NTA's own counts at the General cut-off in 2024, 2025 and 2026 (the plain formula was off by -4%, -4% and +2%).
- **Marks → rank** (`src/config/jeeRank.ts`): NTA publishes no table; it only said 99 percentile needed 165 to 196 marks in Session 2 of 2026. The rest is
  the widest range over several public shift estimates. Always a range, called unofficial, nothing under 72 marks. Also on the full JEE Main report and
  the score forecast page.
- **Remember on this phone:** off by default, only in the browser, per student, never the PwD rank; unticking deletes it. The server stores nothing.
- Unsure: MP rows without a residence mark are read as seats for MP students (cautious). Some MP branch codes are shown as codes because the official
  list does not explain them. NTA's shift-wise notice of 23 April 2026 could not be opened.
- Each year: add the new round to `ROUNDS` / `FILES`, run fetch, build and check for both scripts, and update `src/config/jeeRank.ts`.
- Next: UP (UPTAC), Haryana, Jharkhand and Rajasthan closing ranks, if their official sites can be reached or the founder supplies the files.

## 2027-01-02: JEE notes, exam-level practice and solved official questions (/notes)

- Founder asked for JEE content at real exam level. Gap found: 3,759 official questions but no solution, no JEE-level notes, no Maths notes.
- **Notes** for 9 of the most asked chapters, 3 per subject (`src/content/jee/`): conics, complex numbers and quadratics, integrals; ray optics, rotation,
  magnetism; organic basics, coordination compounds, thermodynamics. Ideas, "when you see this, do this", traps. Original text.
- **36 new practice questions** (half Main level, half Advanced; single, multi-correct, numerical). Written after reading 34 real questions of 2024 to 2026
  for the level. `verify.test.ts` works out every key again by another way (simulation, integration, counting); org-2 uses known pKa values and the
  coordination and thermodynamics statements are partly fixed facts. Answers typed there are not saved and do not change progress.
- **34 official questions solved** (`data/processed/jee_solutions.json`, mostly 2026). Solved before opening the key: 33 agreed; the two-prism question
  (2026 Advanced P2) was a misread figure and was rewritten. Shown on the report and on the notes page; a test checks each against the official key.
- Maths is drawn with KaTeX on the server (`src/app/MathText.tsx`). 2024 Advanced P2 Q41 (peroxide link) moved to p-block.
- Not there: Hindi text of these notes, the other ~55 chapters, 3,725 official solutions, 737 official questions without a chapter.
- Unsure: no teacher has read the notes. Level was judged by comparison with real papers, not by student results.

## 2027-01-02: JEE for the whole syllabus

- **Notes and practice for 73 chapters** (20 + 25 + 19 new: `maths2.ts`, `physics2.ts`, `chemistry2.ts`). 2 new questions per new chapter (one Main, one
  Advanced level); 164 practice questions in all. Second way to every key in `checks.*.ts`; fact questions in Chemistry are checked against a separate table.
  Not written: 3D introduction and Probability of Class 11 (joined with the Class 12 chapters, no official questions filed there).
- **JEE Advanced chapter tests:** `/tests/new` has a level choice; `createAdvancedTest` uses official questions, unseen first, with their own marks
  (single, multiple-correct, numerical). Saved as `tests.exam = 'jee-advanced'`, so they do not change the JEE Main score forecast.
- **JEE solver** (`agents/jeeSolver.ts`, `agent/jeeSolutionsServer.ts`): reads the picture without the key; kept only when its answer equals the official
  key, a second check finds no mistake and every formula can be drawn. Also files questions without a chapter. Shares /api/agent/solutions (every
  second run). **Not run yet:** it needs paid AI credit, `OPENROUTER_TEST_MODEL` removed, and the cron job `solutions-at-night` switched on.
- CLAUDE.md rule 1: exception for this solver written down. The founder asked for solutions to the whole JEE bank; confirm if this rule should read differently.
- Not there: Hindi notes, teacher's review, JEE Advanced as its own goal with a score forecast, welcome tour for JEE.

## 2027-01-02: JEE solver on free AI models

- Founder asked to use a free API for now. In free test mode the solver (only this background job) may run: one question per run, one free model solves,
  another checks, official key must match. Only official question pictures are sent. OpenRouter allows about 50 free requests a day per account;
  15 are kept for the founder's own trials (`freeRequestsLeft`). Students' AI stays off. Cron `solutions-at-night` switched on.
- First live runs (12:48, 12:52 IST) failed: the two picture models were busy and the other two in the list cannot read pictures, yet the question
  was marked as failed. Fixed: pictures go only to `FREE_PICTURE_MODELS`, and a refusal by the service never counts against a question.
- A question failed by a free model is tried again when a paid model is used.
- Founder asked for every free model, Gemini too. Added: Gemini free tier (Helium, Hydrogen, 3.8/3.6 Flash, 3.5 Flash-Lite) as the first choice, a different model
  always checks, and Gemini is used only while Google itself says the key's project is on the free tier (no bill possible from a project with billing).
  **Switched off** (`GEMINI_FREE_SOLVER`): Google's Gemini API terms forbid use as part of an app that under-18s are likely to access. Founder to decide.
- Live run 13:20 IST: Gemma and Nemotron free models all busy (429/503), nothing marked as failed. Added Particle-1 (free, reads pictures) as the first choice.
- Live run 13:28 IST: Particle-1 solved a question (key matched) in about 15 s, but every checker was busy. The check now tries one other model, then the same model in a new conversation.
- 13:45 IST: four solutions saved by Particle-1 (2026 Main 8 Apr S2 q70, q72, q73, q75), all read against their pictures and correct. Cron `solutions-at-night` on,
  every 30 minutes (`2,32 * * * *`) to spread the daily free requests; **set it back to every 10 minutes when a paid model is used**.
- Left over: q8 and q9 of that paper are marked as failed by the first broken runs (agent_events 1155, 1156), so free models skip them; a paid model will try them.
- Founder decision 2027-01-02 (told about Google's under-18 terms first): Gemini switched on for the JEE solver (`GEMINI_FREE_SOLVER=on` in Vercel). Background only; no student data.

## 2027-01-02: JEE Advanced: exam-type questions and a full two-paper mock

- Gemini works live: Helium solved 2026 Main 8 Apr S2 q7 (read and recomputed: correct); Google answered as a free-tier project. Cron `solutions-at-night` back to every 10 minutes.
- Practice: 24 new original JEE Advanced questions (one or more correct, matching lists, single correct; `src/content/jee/advanced.ts`), one in each of 24 chapters. Before, nearly all
  practice questions were number answers, while more than half of a real 2026 paper is not. Each key is recomputed another way in `checks.advanced.ts`.
- Full JEE Advanced mock on /mock for JEE students: Paper 1 (48) and Paper 2 (54) in the 2026 layout (`JEE_ADVANCED_MOCK` in config), official questions of 2007–2022 only,
  so 2024–2026 stay unseen; unseen questions first, chapters spread. Results of both papers are added and compared with the official 2026 qualifying percentages (jeeadv.ac.in press release).
  Sections with too few questions of the printed marks use the same type from other years, so the maximum differs a little from 360; percentages are used.
- Not done: nobody has taken a mock on the live site yet. Next: more Advanced questions per chapter, JEE Advanced as its own goal, a teacher's look at the content.

## 2027-01-02: every JEE chapter now has an Advanced-type question

- 52 more original "one or more correct" questions (`src/content/jee/advanced2.ts`), so all 73 chapters with notes have at least one exam-type question (76 in all with `advanced.ts`).
  Each option has its own reason. Keys are made from the truth of each option and worked out again in `checks.advanced2.ts` (numerical or by counting; a few chemistry facts are
  only stated or compared with measured values). The number of true options varies (2 to 4), so it cannot be guessed.
- Sets like linear programming that no official JEE question in our bank covers have no question.
- Solver: two solutions by Gemini Helium and four by Particle-1 so far, no failures. Next: teacher's look, JEE Advanced as its own goal, Hindi notes.

## 2027-01-02: JEE Advanced as its own goal

- `profiles.jee_goal` ('main' | 'advanced', migration 0070, applied; everyone stays on 'main'). `exam` stays 'jee-main' for both. Chosen at signup and in the profile; changing it clears the target score.
- With the Advanced goal: countdown to JEE Advanced, daily missions of 15 official Advanced questions (2007–2022, so the newest papers stay unseen), a full paper each week (Paper 1 and 2 in turn),
  7-day plan, high-probability chapters (papers since 2013), weak-chapter tests, target out of 360, average of full papers, likely score as a range with the 2026 qualifying percentages (`advancedPredict.ts`).
- JEE Main first: in the 21 days before a JEE Main session (`MAIN_FIRST_DAYS`) missions are JEE Main work, and the student is told why (`jeeFocus` in `jeeDates.ts`).
- Backtest (kept as a test): the 8 most asked chapters of 2013–2024 brought 50% (Maths), 63% (Physics), 69% (Chemistry) of the 2025–26 questions whose chapter is known. About a third of Advanced questions have no chapter yet.
- JEE students can now change their target score on the progress page. The signup year question no longer says NEET for JEE students.
- Not proven: the likely-score range has never been compared with a real result; the weekly all-India mock is still JEE Main only. Reminder emails were not changed.

## 2027-01-02: a chapter for (nearly) every JEE Advanced question

- The 737 Advanced questions without a chapter were read (text from the official pictures) and given one; all 1,379 automatic tags were read once too and 155 corrected.
  Now 2,097 of 2,116 have a chapter: 1,928 in today's books, 169 in topics NCERT removed (solid state, surface chemistry, metallurgy, p-block...), which plans and mocks leave out.
  19 fit no chapter (mostly nuclear chemistry and pure logarithms) and stay empty. Database and JSON checked equal by md5.
- `data/processed/jee_advanced_chapters.json` holds the tags decided by reading; `advfinal.py` lets them win over the classifier, so a rebuild keeps them.
- The backtest is now on nearly all questions and lower: the 8 most asked chapters of 2013–2024 brought 47% (Maths), 52% (Physics), 59% (Chemistry) of 2025–26 (before: 50, 63, 69 on the part with a chapter).
  Help text changed in both languages.
- Unsure: tags are Claude's reading, mostly from short OCR text, not a teacher's. Questions that mix chapters got the main one. Next: a teacher spot check; weekly all-India mock for Advanced.

## 2027-01-02: Journey (/journey): every chapter as a short path of levels

- Founder asked for a more interesting and easier way to prepare than coaching. Order of work and what to measure: `docs/STUDENT_EXPERIENCE.md`.
- Each chapter (NEET and JEE): learn link, three levels of 5 questions, a boss round of 10. One question at a time, no clock, right or wrong at once with the stored checked
  solution, else the confidently linked NCERT passage, else a link to the chapter's main points. No AI call. Every answer is given as "I'm sure", "Not sure" or "I don't know" (`responses.confidence`).
- Stars at 60/80/100% right, worked out from marked attempts; the boss is always open and finishes the chapter. Rules in `src/config/journey.ts`, logic in `src/lib/journey.ts` (tested).
- A round is an ordinary test (`tests.journey_chapter`, `journey_level`, migration 0071), marked by the Marker, so mistakes, weak chapters and estimates use it. It is left out of the test list, the daily build limit and the coordinator.
- Papers of 2025–26 (NEET), 2026 (JEE Main) and 2024–26 (JEE Advanced) stay out where a chapter has at least 15 older questions. One exam per JEE round.
- Start from Today, Practice or /journey. Checked: 360 px in both languages with made-up data; the database accepts a round and refuses a second answer (rolled back). Not checked: signed in on the live site; no student has played it.
- There is no difficulty rating for official questions, so levels differ by question format and paper year, not by measured difficulty. Next: friend challenge.
- Explanations are thin: a stored solution or a confident NCERT passage exists for about 1,740 of 5,890 NEET questions and almost no JEE question; the rest show the right answer and a link to the chapter's main points.

## 2027-01-02: Challenge a friend, See it move, Rescue my marks, one-button Today

- **Challenge** (`/challenge/CODE`, `src/lib/challenge*.ts`, migration 0072): a finished journey round shared by link (WhatsApp or copy, the app sends nothing). Friends of the same exam get the same questions.
  Results show only to someone who has finished the round. Adults by first name, under-18s without a name; link takes new players for 7 days, 20 at most. A friend who must sign up first finds it on Today (cookie, 1 day).
  Privacy notice updated in both languages (version 2027-01-02).
- **See it move** (`/lab`, `src/lib/labs`): 12 hands-on concepts (5 physics, 2 chemistry, 3 biology, 2 maths), each with three things to make happen. Original; a test walks through every slider position: each task can be done and none is done at the start.
- **Rescue my marks** (`/rescue`, `src/lib/rescue.ts`): marks lost in 90 days as sure-but-wrong, slips, not learnt yet, left blank. A question counts by its latest answer; rounds use the student's own questions again, 20 hours later at the earliest.
- **Today**: one main button (`src/lib/todayMain.ts`: open test, first round for a new student, mission, due mistakes, journey), four doors, everything else in one fold that loads afterwards. The 4-step start card and the predicted score are in the fold.
- An answer in a round can no longer be changed (database rule): the right answer has been shown.
- Checked: 360 px in both languages with made-up data; database rules with rolled-back rows (no change of a round answer, ordinary tests unchanged, other students see nothing). Not checked: signed in on the live site, two real players.
- Next: real students; explanations for more questions (about 30% of NEET, almost no JEE).

## 2027-01-02: explanations for every official question, on the free AI models

- Start: an explanation or NCERT passage for about 1,740 of 5,890 NEET questions, 10 of 3,759 JEE questions. The NEET writer was paused on free models and the JEE one did one question per run.
- New `freeSolutionsServer.ts` + `batchSolver.ts`: NEET (all four subjects, text, diagrams attached) 8 per request (15 took the strong model too long) and JEE 6 pictures per request, side by side every 10 minutes. Proof as before: the solver never sees
  the key, code compares with the official key, a different model checks every step, formulas must draw. Tried twice at most in 60 days. Questions with nothing to read come first, then newest papers.
- NEET is solved by Flash-Lite and checked by a strong model, JEE the other way round: strong free models allow about 20 requests a day each, which is the limit of the whole thing.
- First run: 9 kept (all read: correct), 5 thrown away (3 wrong answers, 2 small factual slips found by the checker). Label for students: AI-written, checked by a second AI, ends in the official answer.
- English only; Hindi translation is paused on free models.

## 2027-01-02: first part of the work on limits (explanations, difficulty, Hindi, range, rank)
- **Explanations:** solving and checking are two steps now (`explanation_drafts`, migration 0073): a slow checker no longer loses solved work. The light
  Gemini model solves, the strong ones read, and another strong one goes first in every run.
- **Difficulty:** an AI rates every official question 1 to 5 (`agents/difficulty.ts`, about 40 per request); Journey levels use it. It is an estimate.
- **Hindi:** works on the free model again for explanations, JEE notes (new kind `note`) and the question bank. A changed formula is refused by code.
- **Prediction range:** tested on made-up students of known ability, the old "90%" range held only 82% of exam scores, and 62% when the exam was 5 points
  harder than practice. It is wider now and holds 90% or more, and 88% or more (`predictorCalibration.test.ts`).
- **Chapters:** the page shows how much of later papers the first 8, 12, 16 and 20 chapters brought (`jee/chapterCover.ts`).
- **Weekly mock:** below 100 students the all-India range comes from official results, not from a place among a few.
- **NEET colleges:** state seats of Bihar and Madhya Pradesh from official closing ranks (`scripts/extract/neet_state_ranks.py`).

## 2027-01-02: second part of the work on limits
- **State lists:** UPTAC (196 colleges) and JAC Chandigarh added to the JEE college page (`state_ranks.py`). UPTAC shows no B.Tech ranks for 2025, so its labels are untested.
- **Labs:** 15 more hands-on concepts (27 now), `labs/defs2.ts`, `models2.ts`, `Pictures2.tsx`.
- **Teachers:** `/admin/teachers` makes a private link, `/teacher/<code>` shows one text at a time; migration 0074 (`teacher_ok`).
- **Real results:** students can type in their official score; `/prediction-record` counts how often the range was right (from 10 results on).
- **Search:** `/search` finds official questions by words; JEE text was read by a machine and is used only for finding. Question pictures have three sizes.
- **AI reading of the JEE notes:** `noteAuditServer.ts`, one note per run, findings in `agent_events`. Nobody has judged them yet.
- Full list and what is still open: `docs/LIMITS.md`. Nothing was tried signed in on the live site.

## 2027-01-02 (evening): the founder's list of NEET and JEE limits, one by one

- State seats: NEET Haryana and Jharkhand; B.Tech Jharkhand and Maharashtra's all-India seats (360 colleges, 2026 tested against 2025).
  Lists that name students: only the highest rank per seat group is stored. `FIT_HELD` lowered to 85/50/20 (Maharashtra's "inside" held 54%).
- Held-back questions: 149 past NEET questions went live (29 had only an old damage flag left, 45 Biology 2026, 75 Physics/Chemistry
  retyped from the page image, 47 with a figure); all in `pc_text_checks.jsonl`. 24 stay back (see LIMITS.md).
- NTA's own keys in the repo: `data/processed/official_keys.json` + `scripts/data/apply_official_keys.py` (+ test).
- Lessons and Hindi jobs had been paused since 2026-11-09 to save credit; resumed (migration 0076) on free models only. Without free
  models they refuse to run unless `PAID_NIGHT_JOBS=on`.
- Note audit: LaTeX with single backslashes is now read. Its first find was real (complex numbers, least distance) and is corrected.
- JEE search: one wrong letter in a long word is forgiven, and the chapter's name counts.
- Unsure: lesson pass rate on free models is not known yet; free models are often busy (503).
- Next: watch the jobs for a day; review what the note audit finds.
- Lessons on free models ignore `LESSON_FOCUS_CHAPTERS` and try the 80 lessons rejected in November once more (they cost nothing now).
- The pipeline measured the forecast again after the key and text fixes: Physics top 25% for 2026 is 55% (was 57%), Chemistry 52% (was 51%); `/demo` shows the new numbers.
