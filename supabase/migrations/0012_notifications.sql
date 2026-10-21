-- 0012: notifications from the agents.
-- profiles.mission_reminders: the student gets a short email when the Study Agent has prepared today's mission.
--   On by default (service email about the student's own study); the student can turn it off on /profile or with
--   the link in every email.
-- parental_consents.weekly_report: the parent who gave consent gets a weekly progress summary. On by default; the
--   parent can stop it with the link in every email (no account needed). Only the server writes it.

alter table profiles add column mission_reminders boolean not null default true;
grant update (mission_reminders) on profiles to authenticated;

alter table parental_consents add column weekly_report boolean not null default true;
