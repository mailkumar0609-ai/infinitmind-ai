-- 0004: security-advisor fixes after 0003.
-- 1. can_track(uid) was callable by any signed-in user for ANY uid (via /rest/v1/rpc/can_track), revealing whether
--    another student is a minor / has consent. It now answers only for the caller's own id.
-- 2. set_updated_at() gets a fixed search_path.

create or replace function can_track(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select uid = auth.uid() and exists (
    select 1 from profiles p
     where p.id = uid and p.onboarded_at is not null
       and (p.is_minor = false or p.parental_consent_at is not null));
$$;

alter function set_updated_at() set search_path = public;
