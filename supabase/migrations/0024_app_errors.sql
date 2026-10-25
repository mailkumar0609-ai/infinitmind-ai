-- 0024: app_errors — server errors caught by Next.js (src/instrumentation.ts onRequestError), for monitoring without
-- an outside service. Holds no personal data: the path without its query string, the method, the kind of route, the
-- error digest and the first 500 characters of the message. Server-only (RLS on, no policies: only the service role
-- reads or writes). The daily job alerts the admins when errors spike and deletes rows older than 30 days; the weekly
-- founder digest lists the count and the paths that failed most.

create table app_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  path text not null,
  method text not null,
  route_kind text,
  digest text,
  message text not null
);
create index on app_errors (at desc);
alter table app_errors enable row level security;
