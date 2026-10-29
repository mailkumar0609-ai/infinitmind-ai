-- Daily study hours chosen by the student for their course (/plan; src/config/tracks.ts STUDY_HOUR_OPTIONS).
-- Null = the track's default (Class 11: 2 h, Class 12: 3 h, dropper: 6 h). Students may change only their own.
alter table profiles add column daily_study_hours smallint check (daily_study_hours between 1 and 12);
grant update (daily_study_hours) on profiles to authenticated;
