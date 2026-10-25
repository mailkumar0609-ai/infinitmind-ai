-- Tests for migration 0025 (consent records, withdrawal erases activity). Local Postgres only: apply every
-- migration in order to an empty database (with the auth stubs: roles anon / authenticated / service_role, an
-- auth.users table and auth.uid() reading the test.uid setting), then:
--   psql -d <test db> -f supabase/tests/consent_test.sql      → every line must print PASS.
create function pg_temp.expect(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok then raise notice 'PASS %', label; else raise notice 'FAIL %', label; end if;
end $$;
create function pg_temp.denied(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;
grant execute on function pg_temp.expect(boolean, text) to public;
grant execute on function pg_temp.denied(text) to public;

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000c1');
insert into profiles (id, display_name, is_minor, onboarded_at) values ('00000000-0000-0000-0000-0000000000c1', 'Asha', true, now());
insert into parental_consents (id, student_id, parent_email, token_hash, expires_at) values
  ('00000000-0000-0000-0000-00000000c0c1', '00000000-0000-0000-0000-0000000000c1', 'p@x.in', 'tok-c1', now() + interval '1 day');
insert into tests (id, kind, pattern_id, title, duration_min, created_for) values
  ('22222222-2222-2222-2222-222222222222', 'chapter', 'bio90', 'Mine', 30, '00000000-0000-0000-0000-0000000000c1');

-- students may not decide their own consent, through either function
set test.uid = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent_v2('tok-c1', 'granted', 'v', 'parent', 1980, null, null)$$), 'student cannot call v2');
select pg_temp.expect(pg_temp.denied($$select erase_student_activity(auth.uid())$$), 'student cannot call erase_student_activity');
reset role;

set role service_role;
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent('tok-c1', 'granted')$$), 'old decision function is no longer callable');
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent_v2('tok-c1', 'granted', 'v1', 'parent', extract(year from now())::int - 10, null, null)$$), 'a parent under 18 is refused');
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent_v2('tok-c1', 'granted', 'v1', 'uncle', 1980, null, null)$$), 'an unknown relation is refused');
select pg_temp.expect(pg_temp.denied($$select decide_parental_consent_v2('tok-c1', 'granted', null, 'parent', 1980, null, null)$$), 'a grant needs the notice version');
select pg_temp.expect(decide_parental_consent_v2('tok-c1', 'granted', 'v1', 'guardian', 1980, 'iphash', 'UA') = 'granted', 'valid grant');
reset role;
select pg_temp.expect((select parental_consent_at is not null from profiles where id = '00000000-0000-0000-0000-0000000000c1'), 'profile now consented');
select pg_temp.expect((select notice_version = 'v1' and parent_relation = 'guardian' and parent_birth_year = 1980 and decided_ip_hash = 'iphash'
                       from parental_consents where token_hash = 'tok-c1'), 'evidence stored with the consent');
select pg_temp.expect((select count(*) = 1 from consent_events where event = 'granted'), 'grant written to the trail');

-- the student studies
insert into attempts (test_id, student_id) values ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect((select count(*) = 1 from attempts where student_id = '00000000-0000-0000-0000-0000000000c1'), 'activity saved after consent');

set role service_role;
select pg_temp.expect(decide_parental_consent_v2('tok-c1', 'withdrawn', 'v1', null, null, 'iphash2', 'UA2') = 'withdrawn', 'withdrawal accepted');
reset role;
select pg_temp.expect((select parental_consent_at is null from profiles where id = '00000000-0000-0000-0000-0000000000c1'), 'consent removed from profile');
select pg_temp.expect((select count(*) = 0 from attempts where student_id = '00000000-0000-0000-0000-0000000000c1'), 'attempts erased on withdrawal');
select pg_temp.expect((select count(*) = 0 from tests where created_for = '00000000-0000-0000-0000-0000000000c1'), 'personal tests erased on withdrawal');
select pg_temp.expect((select count(*) = 1 from consent_events where event = 'data_erased' and (detail ->> 'attempts')::int = 1), 'erasure written to the trail');
select pg_temp.expect((select count(*) = 1 from profiles where id = '00000000-0000-0000-0000-0000000000c1'), 'account itself stays');

-- the student can read their own trail but not the hashes
set test.uid = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;
select pg_temp.expect((select count(*) = 3 from consent_events), 'student reads own trail');
select pg_temp.expect(pg_temp.denied($$select ip_hash from consent_events$$), 'student cannot read ip hashes');
reset role;
