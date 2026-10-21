-- RLS / consent tests for migrations 0003 + 0004. Local Postgres only (0001 with auth stubs + 0002 applied first).
-- Run from the repo root: psql -d <test db> -f supabase/tests/0003_consent_rls_test.sql   → every line must print PASS.
-- Test harness for 0003. Run as superuser on a DB with 0001 (stubbed) + 0002 applied, BEFORE 0003.
-- Mimic Supabase: auth.uid() from a session setting; default grants to anon/authenticated/service_role.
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
