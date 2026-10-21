-- 0014: weekly all-India mock with rank.
-- weekly_mocks  one shared 90-question Biology mock per India week (Monday–Sunday), built by the server.
-- mock_results  each student's FIRST submitted attempt of a weekly mock (retakes do not change rank).
-- my_mock_rank(mock)      the caller's rank, participants and percentile (NTA style: % scoring ≤ you). Never returns
--                         other students' identities (many users are minors).
-- mock_histogram(mock)    score distribution in 40-mark buckets, only when 20+ students took it (aggregate only).

create table weekly_mocks (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,              -- Monday (India date)
  test_id uuid not null unique references tests(id) on delete cascade,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table weekly_mocks enable row level security;
create policy "read weekly mocks" on weekly_mocks for select to authenticated using (true);

create table mock_results (
  mock_id uuid not null references weekly_mocks(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null references attempts(id) on delete cascade,
  score smallint not null,
  max_score smallint not null,
  submitted_at timestamptz not null,
  primary key (mock_id, student_id)
);
create index on mock_results (mock_id, score desc);
alter table mock_results enable row level security;
create policy "read own mock results" on mock_results for select to authenticated using (student_id = auth.uid());

create function my_mock_rank(p_mock uuid)
returns table (score int, max_score int, rank int, participants int, percentile real)
language sql stable security definer set search_path = public as $$
  with me as (select r.score, r.max_score from mock_results r where r.mock_id = p_mock and r.student_id = auth.uid()),
       allr as (select r.score from mock_results r where r.mock_id = p_mock)
  select me.score, me.max_score,
         (select count(*) from allr where allr.score > me.score)::int + 1,
         (select count(*) from allr)::int,
         (100.0 * (select count(*) from allr where allr.score <= me.score) / (select count(*) from allr))::real
    from me;
$$;

create function mock_histogram(p_mock uuid)
returns table (bucket_from int, bucket_to int, students int)
language sql stable security definer set search_path = public as $$
  select (floor(r.score / 40.0) * 40)::int, (floor(r.score / 40.0) * 40 + 39)::int, count(*)::int
    from mock_results r
   where r.mock_id = p_mock
     and (select count(*) from mock_results x where x.mock_id = p_mock) >= 20
   group by 1, 2
   order by 1;
$$;
revoke execute on function my_mock_rank(uuid) from public, anon;
revoke execute on function mock_histogram(uuid) from public, anon;
grant execute on function my_mock_rank(uuid) to authenticated, service_role;
grant execute on function mock_histogram(uuid) to authenticated, service_role;
