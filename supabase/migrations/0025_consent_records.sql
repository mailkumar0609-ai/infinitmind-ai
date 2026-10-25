-- 0025: stronger parental consent records (DPDP Act 2023 s. 9; DPDP Rules 2025, Rule 10, in force ~May 2027).
--
-- 1. Each decision now records what the parent agreed to and how: the privacy notice version shown, the parent's
--    relation (parent / guardian), their declared year of birth (must make them 18 or older), and a hash of the IP
--    address and the browser's user agent. The emailed link still proves the parent controls that email address.
--    `verification_method` keeps room for a government identity check (DigiLocker) before Rule 10 applies.
-- 2. consent_events: an append-only trail of every request, decision, withdrawal and erasure.
-- 3. Withdrawing consent erases the student's tracked activity (tests, answers, progress, missions, card reviews),
--    not just stops new tracking (DPDP Act s. 8(7): erase personal data once consent is withdrawn). The account,
--    profile and content reports stay; the student can delete the account from the profile.

alter table parental_consents
  add column notice_version text,
  add column parent_relation text check (parent_relation in ('parent', 'guardian')),
  add column parent_birth_year int check (parent_birth_year between 1900 and 2100),
  add column decided_ip_hash text,
  add column decided_user_agent text;

grant select (notice_version, parent_relation) on parental_consents to authenticated;

create table consent_events (
  id bigint generated always as identity primary key,
  consent_id uuid references parental_consents(id) on delete set null,
  student_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (event in ('requested', 'granted', 'declined', 'withdrawn', 'data_erased')),
  at timestamptz not null default now(),
  notice_version text,
  ip_hash text,
  user_agent text,
  detail jsonb
);
create index on consent_events (student_id, at desc);

alter table consent_events enable row level security;
create policy "student reads own consent events" on consent_events for select to authenticated
  using (student_id = auth.uid());
revoke all on consent_events from anon, authenticated;
grant select (id, consent_id, student_id, event, at, notice_version) on consent_events to authenticated;

-- Erase everything we track about a student's study (not the account itself). Returns rows removed per table.
create function erase_student_activity(p_student uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n jsonb := '{}'::jsonb;
  k int;
begin
  delete from attempts where student_id = p_student;            get diagnostics k = row_count; n := n || jsonb_build_object('attempts', k);
  delete from mock_results where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('mock_results', k);
  delete from concept_mastery where student_id = p_student;     get diagnostics k = row_count; n := n || jsonb_build_object('concept_mastery', k);
  delete from line_reviews where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('line_reviews', k);
  delete from line_mastery where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('line_mastery', k);
  delete from daily_missions where student_id = p_student;      get diagnostics k = row_count; n := n || jsonb_build_object('daily_missions', k);
  delete from agent_events where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('agent_events', k);
  delete from tests where created_for = p_student;              get diagnostics k = row_count; n := n || jsonb_build_object('tests', k);
  return n;
end $$;
revoke execute on function erase_student_activity(uuid) from public, anon, authenticated;
grant execute on function erase_student_activity(uuid) to service_role;

-- The parent's decision, with its evidence. Replaces decide_parental_consent(text, text), which is no longer callable.
-- Returns the new status, or null if the token is unknown or expired. Raises if a grant lacks a valid declaration.
create function decide_parental_consent_v2(
  p_token_hash text, p_decision text, p_notice_version text, p_relation text, p_birth_year int,
  p_ip_hash text, p_user_agent text)
returns text language plpgsql security definer set search_path = public as $$
declare
  c parental_consents%rowtype;
  erased jsonb;
begin
  if p_decision not in ('granted', 'declined', 'withdrawn') then
    raise exception 'invalid decision %', p_decision;
  end if;
  select * into c from parental_consents where token_hash = p_token_hash for update;
  if not found then
    return null;
  end if;
  if p_decision = 'withdrawn' then
    if c.status <> 'granted' then return c.status; end if;          -- only a granted consent can be withdrawn
  elsif c.status <> 'pending' or c.expires_at < now() then
    return case when c.status = 'pending' then null else c.status end;  -- expired, or already decided
  end if;
  if p_decision = 'granted' then
    if p_relation is null or p_relation not in ('parent', 'guardian') then
      raise exception 'relation required';
    end if;
    if p_birth_year is null or p_birth_year < 1900 or p_birth_year > extract(year from now())::int - 18 then
      raise exception 'parent must be 18 or older';
    end if;
    if p_notice_version is null then
      raise exception 'notice version required';
    end if;
  end if;

  update parental_consents
     set status = p_decision,
         decided_at = now(),
         verification_method = case when p_decision = 'granted' then 'email_declaration' else verification_method end,
         notice_version = case when p_decision = 'granted' then p_notice_version else notice_version end,
         parent_relation = case when p_decision = 'granted' then p_relation else parent_relation end,
         parent_birth_year = case when p_decision = 'granted' then p_birth_year else parent_birth_year end,
         decided_ip_hash = coalesce(p_ip_hash, decided_ip_hash),
         decided_user_agent = coalesce(left(p_user_agent, 300), decided_user_agent)
   where id = c.id;
  update profiles
     set parental_consent_at = case when p_decision = 'granted' then now() else null end
   where id = c.student_id;
  insert into consent_events (consent_id, student_id, event, notice_version, ip_hash, user_agent)
  values (c.id, c.student_id, p_decision, p_notice_version, p_ip_hash, left(p_user_agent, 300));

  if p_decision = 'withdrawn' then
    erased := erase_student_activity(c.student_id);
    insert into consent_events (consent_id, student_id, event, detail) values (c.id, c.student_id, 'data_erased', erased);
  end if;
  return p_decision;
end $$;
revoke execute on function decide_parental_consent_v2(text, text, text, text, int, text, text) from public, anon, authenticated;
grant execute on function decide_parental_consent_v2(text, text, text, text, int, text, text) to service_role;

revoke execute on function decide_parental_consent(text, text) from service_role;
