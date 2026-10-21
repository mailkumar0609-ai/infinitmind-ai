-- 0003: S8 sign-in, student profiles and parental consent (CLAUDE.md rule 8, DPDP Act 2023).
--
-- 1. Students create and edit their own profile, but can never write the consent fields.
--    `is_minor` is set once, at onboarding; `parental_consent_at` is only written by decide_parental_consent().
-- 2. parental_consents: one row per request sent to a parent/guardian. Only the server (service role) writes it.
-- 3. Tracking gate: no attempts or answers are stored for an under-18 student until a parent has consented.
--
-- Verification today is `email_declaration` (parent receives a link at the address the student gave and declares
-- they are the parent/guardian and an adult). DPDP Rules 2025, Rule 10 (in force ~May 2027) asks for the parent's
-- identity and age to be verified (e.g. DigiLocker); `verification_method` leaves room for that.

-- ── 1. profiles ────────────────────────────────────────────────────────────
alter table profiles add column onboarded_at timestamptz;

drop policy "own profile" on profiles;
create policy "read own profile" on profiles for select to authenticated
  using (id = auth.uid());
create policy "create own profile" on profiles for insert to authenticated
  with check (id = auth.uid() and parental_consent_at is null);
create policy "update own profile" on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Column privileges: the consent fields are not writable by students at all.
revoke insert, update, delete on profiles from anon, authenticated;
revoke select on profiles from anon;
grant select on profiles to authenticated;
grant insert (id, display_name, preferred_language, study_stage, target_year, is_minor, onboarded_at)
  on profiles to authenticated;
grant update (display_name, preferred_language, study_stage, target_year) on profiles to authenticated;

-- ── 2. parental consent requests ──────────────────────────────────────────
create table parental_consents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  parent_email text not null check (position('@' in parent_email) > 1),
  parent_name text,
  token_hash text not null unique,               -- sha256 of the emailed token; the token itself is never stored
  status text not null default 'pending'
    check (status in ('pending', 'granted', 'declined', 'withdrawn', 'superseded')),
  verification_method text check (verification_method in ('email_declaration', 'digilocker')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz
);
create index on parental_consents (student_id, requested_at desc);

alter table parental_consents enable row level security;
create policy "student reads own consent requests" on parental_consents for select to authenticated
  using (student_id = auth.uid());
revoke all on parental_consents from anon, authenticated;
grant select (id, student_id, parent_email, status, verification_method, requested_at, expires_at, decided_at)
  on parental_consents to authenticated;

-- Record a parent's decision atomically. Called by the server (service role) after the parent opens the link.
-- decision: 'granted' | 'declined' | 'withdrawn'. Returns the new status, or null if the token is unknown/expired.
create function decide_parental_consent(p_token_hash text, p_decision text)
returns text language plpgsql security definer set search_path = public as $$
declare
  c parental_consents%rowtype;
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
  update parental_consents
     set status = p_decision, decided_at = now(),
         verification_method = case when p_decision = 'granted' then 'email_declaration' else verification_method end
   where id = c.id;
  update profiles
     set parental_consent_at = case when p_decision = 'granted' then now() else null end
   where id = c.student_id;
  return p_decision;
end $$;
revoke execute on function decide_parental_consent(text, text) from public, anon, authenticated;
grant execute on function decide_parental_consent(text, text) to service_role;

-- ── 3. tracking gate ──────────────────────────────────────────────────────
-- True when we may store this student's activity: an adult, or a minor whose parent has consented.
create function can_track(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p
                 where p.id = uid and p.onboarded_at is not null
                   and (p.is_minor = false or p.parental_consent_at is not null));
$$;
revoke execute on function can_track(uuid) from public, anon;
grant execute on function can_track(uuid) to authenticated, service_role;

drop policy "start own attempts" on attempts;
create policy "start own attempts" on attempts for insert to authenticated
  with check (student_id = auth.uid() and score is null and result is null and submitted_at is null
              and can_track(auth.uid()));

drop policy "answer while attempt is open" on responses;
create policy "answer while attempt is open" on responses for insert to authenticated
  with check (can_track(auth.uid()) and exists (select 1 from attempts a where a.id = attempt_id
                      and a.student_id = auth.uid() and a.submitted_at is null));
drop policy "change answer while attempt is open" on responses;
create policy "change answer while attempt is open" on responses for update to authenticated
  using (exists (select 1 from attempts a where a.id = attempt_id
                 and a.student_id = auth.uid() and a.submitted_at is null))
  with check (can_track(auth.uid()) and exists (select 1 from attempts a where a.id = attempt_id
                      and a.student_id = auth.uid() and a.submitted_at is null));
