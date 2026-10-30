-- Sign in with username (or email) and password (founder request 2026-10-30). The email stays on the account: it is
-- verified once with a code at sign-up, used for "forgot password" (sign in with a code) and parental consent.
alter table profiles add column username text unique
  check (username ~ '^[a-z0-9_.]{3,20}$' and username !~ '^\.|\.$|\.\.');
grant update (username) on profiles to authenticated;

-- Wrong-password lockout (5 wrong tries → 15 minutes), keyed by the username or email typed. Service role only.
create table login_failures (
  who text primary key,
  fails int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table login_failures enable row level security;
revoke all on login_failures from anon, authenticated;

-- Username → the account's email, for the server's password sign-in only (never callable by students or visitors).
create function public.email_for_login(p_username text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email from auth.users u join public.profiles p on p.id = u.id where p.username = lower(p_username)
$$;
revoke execute on function public.email_for_login(text) from public, anon, authenticated;
grant execute on function public.email_for_login(text) to service_role;
