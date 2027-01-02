-- 0072: two more uses of the short round (see 0071).
--  tests.rescue      a "Rescue my marks" round: the student's own lost questions of one kind
--  tests.is_round    any short round (journey or rescue): left out of test lists and daily build limits
--  challenges        a finished journey round shared by link; friends play the same questions
--  challenge_players who plays; only the server reads other players' results
-- An answer given in a round is final (the right answer is shown at once), so it can no longer be changed.
alter table tests add column rescue text check (rescue in ('sure', 'slip', 'gap', 'blank'));
alter table tests add constraint tests_one_round_kind check (journey_level is null or rescue is null);
alter table tests add column is_round boolean generated always as (journey_level is not null or rescue is not null) stored;

create table challenges (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  test_id uuid not null unique references tests(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table challenges enable row level security;
create policy "read own challenges" on challenges for select to authenticated using (created_by = auth.uid());
revoke all on challenges from anon, authenticated;
grant select on challenges to authenticated;

create table challenge_players (
  code text not null references challenges(code) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null unique references attempts(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (code, student_id)
);
create index challenge_players_student on challenge_players (student_id);
alter table challenge_players enable row level security;
create policy "read own challenge entries" on challenge_players for select to authenticated using (student_id = auth.uid());
revoke all on challenge_players from anon, authenticated;
grant select on challenge_players to authenticated;

create function attempt_is_round(p_attempt uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from attempts a join tests t on t.id = a.test_id where a.id = p_attempt and a.student_id = auth.uid() and t.is_round);
$$;
revoke execute on function attempt_is_round(uuid) from public, anon;
grant execute on function attempt_is_round(uuid) to authenticated, service_role;

drop policy "change answer while attempt is open" on responses;
create policy "change answer while attempt is open" on responses for update to authenticated
  using (attempt_accepts(attempt_id, question_id) and not attempt_is_round(attempt_id))
  with check (can_track(auth.uid()) and attempt_accepts(attempt_id, question_id));
