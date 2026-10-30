-- 0032: plans (Free / Plus / Pro) and the 7-day Plus trial (founder pricing doc, 2026-10-30).
--
-- plan + plan_until: the paid plan and when it ends. Only the server sets them (when a payment is confirmed).
-- trial_ends_at: every student gets 7 days of Plus from sign-up; students who already exist get 7 days from today
--   (the default is evaluated for each existing row when the column is added).
-- Students cannot write these columns: insert/update grants on profiles are per column and these are not granted.
-- Daily limits per plan live in src/config/plans.ts (rule 3), not here.
--
-- Also: students may insert `username` with their profile at onboarding (chosen on the sign-up form). Migration 0031
-- granted update only, so onboarding failed for students who signed up with the form.

alter table profiles
  add column plan text not null default 'free' check (plan in ('free', 'plus', 'pro')),
  add column plan_until timestamptz,
  add column trial_ends_at timestamptz default (now() + interval '7 days');

grant insert (username) on profiles to authenticated;
