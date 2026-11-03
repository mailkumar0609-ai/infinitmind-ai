-- Every visit to an admin page that shows student data is recorded: who (the admin's email), when, and which page.
-- Written only by the server with the service role. No one reads it from the app; the founder reads it in Supabase.
create table admin_access_log (
  id bigint generated always as identity primary key,
  admin_email text not null,
  path text not null,
  at timestamptz not null default now()
);
create index admin_access_log_at_idx on admin_access_log (at desc);
alter table admin_access_log enable row level security;
revoke all on admin_access_log from anon, authenticated;
