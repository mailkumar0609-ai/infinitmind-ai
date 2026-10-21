-- RLS tests for migrations 0003–0005 and the past-paper seed. Local Postgres only:
-- create a DB, apply 0001 (with the auth stubs from scripts/README) + 0002, then from the repo root:
--   psql -d <test db> -f supabase/tests/rls_test.sql      → every line must print PASS.
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon, service_role;
grant execute on function auth.uid() to authenticated, anon, service_role;
grant usage on schema public to authenticated, anon, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter role service_role bypassrls;

\i supabase/migrations/0003_auth_profiles_consent.sql
grant select, insert, update, delete on parental_consents to service_role;
grant select, insert, update, delete on profiles to service_role;

insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
                              ('00000000-0000-0000-0000-00000000000c');
insert into subjects (id, name_en) values ('zoology', 'Zoology') on conflict do nothing;
insert into tests (id, kind, pattern_id, title, duration_min) values
  ('11111111-1111-1111-1111-111111111111', 'mock', 'bio90', 'T', 90);

create function pg_temp.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok then raise notice 'PASS %', label; else raise notice 'FAIL %', label; end if;
end $$;
create function pg_temp.denied(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  raise notice '  denied with % %', sqlstate, left(sqlerrm, 70);
  return true;
end $$;

-- ── student A: a minor ──────────────────────────────────────────────────
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
insert into profiles (id, display_name, preferred_language, study_stage, target_year, is_minor, onboarded_at)
  values ('00000000-0000-0000-0000-00000000000a', 'A', 'hi', 'class12', 2027, true, now());
select pg_temp.expect(pg_temp.denied($$insert into profiles (id, parental_consent_at) values ('00000000-0000-0000-0000-00000000000b', now())$$), 'cannot create a profile for someone else / with consent');
select pg_temp.expect(pg_temp.denied($$update profiles set parental_consent_at = now() where id = auth.uid()$$), 'minor cannot set own consent');
select pg_temp.expect(pg_temp.denied($$update profiles set is_minor = false where id = auth.uid()$$), 'minor cannot flip is_minor');
update profiles set display_name = 'Asha', preferred_language = 'en' where id = auth.uid();
select pg_temp.expect((select display_name from profiles where id = auth.uid()) = 'Asha', 'can edit own name/language');
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid())$$), 'minor without consent: attempt blocked');
select pg_temp.expect(pg_temp.denied($$insert into parental_consents (student_id, parent_email, token_hash, expires_at) values (auth.uid(), 'p@x.in', 'h', now() + interval '1 day')$$), 'student cannot write consent rows');
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent('h', 'granted')$$), 'student cannot call decide_parental_consent');
select pg_temp.expect(pg_temp.denied($$select token_hash from parental_consents$$), 'student cannot read token hashes');
reset role;

-- ── server (service role): request + parent grants ─────────────────────
set role service_role;
insert into parental_consents (student_id, parent_email, token_hash, expires_at) values
  ('00000000-0000-0000-0000-00000000000a', 'parent@x.in', 'tok-ok', now() + interval '7 days'),
  ('00000000-0000-0000-0000-00000000000a', 'parent@x.in', 'tok-old', now() - interval '1 day');
select pg_temp.expect(decide_parental_consent('tok-old', 'granted') is null, 'expired token is refused');
select pg_temp.expect(decide_parental_consent('nope', 'granted') is null, 'unknown token is refused');
select pg_temp.expect(decide_parental_consent('tok-ok', 'granted') = 'granted', 'parent grants');
select pg_temp.expect(decide_parental_consent('tok-ok', 'declined') = 'granted', 'a decided request cannot be re-decided');
reset role;

set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select pg_temp.expect((select parental_consent_at is not null from profiles where id = auth.uid()), 'consent recorded on profile');
select pg_temp.expect((select count(*) from parental_consents) = 2, 'student sees own consent requests');
insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid());
select pg_temp.expect(true, 'minor with consent: attempt allowed');
reset role;

set role service_role;
select pg_temp.expect(decide_parental_consent('tok-ok', 'withdrawn') = 'withdrawn', 'parent withdraws');
reset role;
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid())$$), 'after withdrawal: attempt blocked again');
reset role;

-- ── student B: an adult; C: not onboarded ──────────────────────────────
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
insert into profiles (id, display_name, is_minor, onboarded_at) values ('00000000-0000-0000-0000-00000000000b', 'B', false, now());
insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid());
select pg_temp.expect(true, 'adult: attempt allowed');
select pg_temp.expect((select count(*) from profiles) = 1, 'B sees only own profile');
select pg_temp.expect((select count(*) from parental_consents) = 0, 'B sees no one else''s consent rows');
reset role;
set test.uid = '00000000-0000-0000-0000-00000000000c';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid())$$), 'no profile yet: attempt blocked');
reset role;
set role anon;
select pg_temp.expect(pg_temp.denied($$select * from profiles$$), 'anon cannot read profiles');
reset role;

-- ── 0004 ──
\i supabase/migrations/0004_harden_functions.sql
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select pg_temp.expect(can_track('00000000-0000-0000-0000-00000000000b'), '0004: own id still answers');
select pg_temp.expect(not can_track('00000000-0000-0000-0000-00000000000a'), '0004: another student''s id reveals nothing');
insert into attempts (test_id, student_id) values ('11111111-1111-1111-1111-111111111111', auth.uid());
select pg_temp.expect(true, '0004: adult attempt still allowed');
reset role;
-- Runs after m3_test.sql (0003 + 0004 applied, users a/b/c, test 1111..., B adult with an open attempt).
\i supabase/migrations/0005_test_player.sql

-- fixture: a small paper with 3 approved + 1 draft question
insert into subjects (id, name_en) values ('botany', 'Botany') on conflict do nothing;
insert into papers (id, year, exam) values ('2025_NEET_main_45', 2025, 'NEET'), ('2022_NEET_main_Q2', 2022, 'NEET');
insert into questions (id, source, paper_id, q_no, subject_id, stem_en, answer, status) values
  ('2025_NEET_main_45_q91', 'pyq', '2025_NEET_main_45', 91, 'botany', 'Q1', 'A', 'approved'),
  ('2025_NEET_main_45_q92', 'pyq', '2025_NEET_main_45', 92, 'botany', 'Q2', 'B', 'approved'),
  ('2025_NEET_main_45_q93', 'pyq', '2025_NEET_main_45', 93, 'zoology', 'Q3', 'C', 'approved'),
  ('2025_NEET_main_45_q94', 'pyq', '2025_NEET_main_45', 94, 'zoology', 'Q4', 'D', 'draft'),
  ('2022_NEET_main_Q2_q101', 'pyq', '2022_NEET_main_Q2', 101, 'botany', 'old', 'A', 'approved');
\i supabase/data/past_paper_tests.sql
\i supabase/data/past_paper_tests.sql
select pg_temp.expect((select count(*) from tests where pattern_id = 'biology-pyq') = 1, 'seed: one test for 2025, none for 2022 (Section B years)');
select pg_temp.expect((select string_agg(question_id || '@' || position, ',' order by position) from test_questions where test_id = md5('paper-test:2025_NEET_main_45')::uuid)
  = '2025_NEET_main_45_q91@1,2025_NEET_main_45_q92@2,2025_NEET_main_45_q93@3', 'seed: approved questions only, paper order, idempotent');
select pg_temp.expect((select duration_min from tests where id = md5('paper-test:2025_NEET_main_45')::uuid) = 3, 'seed: 1 minute per question');

-- B (adult) closes the old open attempt from the 0003 tests, then starts the paper test
update attempts set submitted_at = now() where student_id = '00000000-0000-0000-0000-00000000000b';
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$select answer from questions limit 1$$), 'student cannot read answer keys');
select pg_temp.expect(pg_temp.denied($$select explanation_en from questions limit 1$$), 'student cannot read explanations');
select pg_temp.expect((select count(*) from questions) = 4, 'student still reads approved question text');
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id, started_at) values (md5('paper-test:2025_NEET_main_45')::uuid, auth.uid(), now() + interval '1 day')$$), 'cannot choose own start time');
insert into attempts (test_id, student_id) values (md5('paper-test:2025_NEET_main_45')::uuid, auth.uid());
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id) values (md5('paper-test:2025_NEET_main_45')::uuid, auth.uid())$$), 'only one open attempt per test');
create temp table ids as select id from attempts where student_id = auth.uid() and submitted_at is null;
insert into responses (attempt_id, question_id, chosen, marked_for_review) select id, '2025_NEET_main_45_q91', 'B', true from ids;
update responses set chosen = 'A', marked_for_review = false where question_id = '2025_NEET_main_45_q91';
select pg_temp.expect((select chosen = 'A' and not marked_for_review from responses where question_id = '2025_NEET_main_45_q91'), 'answer, mark for review, change answer');
select pg_temp.expect(pg_temp.denied($$insert into responses (attempt_id, question_id, chosen) select id, '2025_NEET_main_45_q94', 'D' from ids$$), 'cannot answer a question outside the test');
select pg_temp.expect(pg_temp.denied($$update responses set answered_at = now() - interval '1 day'$$), 'cannot backdate answered_at');
select pg_temp.expect(pg_temp.denied($$update attempts set submitted_at = now()$$), 'student cannot submit/alter attempt directly');
reset role;

-- time runs out: move the start back beyond duration + grace
update attempts set started_at = now() - interval '10 minutes' where student_id = '00000000-0000-0000-0000-00000000000b' and submitted_at is null;
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$insert into responses (attempt_id, question_id, chosen) select id, '2025_NEET_main_45_q92', 'B' from ids$$), 'after the deadline: no new answers');
update responses set chosen = 'C' where question_id = '2025_NEET_main_45_q91';
select pg_temp.expect((select chosen = 'A' from responses where question_id = '2025_NEET_main_45_q91'), 'after the deadline: answers cannot change');
reset role;

-- minor without consent (A after withdrawal) cannot start
set test.uid = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$insert into attempts (test_id, student_id) values (md5('paper-test:2025_NEET_main_45')::uuid, auth.uid())$$), 'minor without consent cannot start a paper test');
reset role;

-- PostgREST-style upsert (insert … on conflict do update rewrites the key columns)
update attempts set submitted_at = now() where submitted_at is null;
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
insert into attempts (test_id, student_id) values (md5('paper-test:2025_NEET_main_45')::uuid, auth.uid());
insert into responses (attempt_id, question_id, chosen, marked_for_review, time_taken_sec)
  select id, '2025_NEET_main_45_q92', 'B', false, 10 from attempts where student_id = auth.uid() and submitted_at is null
  on conflict (attempt_id, question_id) do update set attempt_id = excluded.attempt_id, question_id = excluded.question_id,
     chosen = excluded.chosen, marked_for_review = excluded.marked_for_review, time_taken_sec = excluded.time_taken_sec;
insert into responses (attempt_id, question_id, chosen, marked_for_review, time_taken_sec)
  select id, '2025_NEET_main_45_q92', 'C', true, 25 from attempts where student_id = auth.uid() and submitted_at is null
  on conflict (attempt_id, question_id) do update set attempt_id = excluded.attempt_id, question_id = excluded.question_id,
     chosen = excluded.chosen, marked_for_review = excluded.marked_for_review, time_taken_sec = excluded.time_taken_sec;
select pg_temp.expect((select chosen = 'C' and marked_for_review and time_taken_sec = 25 from responses r join attempts a on a.id = r.attempt_id
  where a.submitted_at is null and r.question_id = '2025_NEET_main_45_q92'), 'upsert (as the app does it) works');
select pg_temp.expect(pg_temp.denied($$insert into responses (attempt_id, question_id, chosen) select id, '2025_NEET_main_45_q92', 'A' from attempts where student_id = auth.uid() and submitted_at is null
  on conflict (attempt_id, question_id) do update set question_id = '2025_NEET_main_45_q94'$$), 'upsert cannot move an answer to a question outside the test');
reset role;
