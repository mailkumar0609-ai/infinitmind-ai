-- 0065: a student only reads approved questions of the exam they prepare for (profiles.exam), so JEE Main
-- Physics/Chemistry never shows up in NEET practice and the other way round. Server jobs that use the service
-- role are not affected and must filter by questions.exam themselves.
create or replace function public.my_exam() returns text
  language sql stable security definer set search_path = public
  as $$ select coalesce((select exam from profiles where id = auth.uid()), 'neet') $$;
revoke all on function public.my_exam() from public;
grant execute on function public.my_exam() to authenticated;

drop policy "read approved questions" on questions;
create policy "read approved questions" on questions for select to authenticated
  using (status = 'approved' and exam = public.my_exam());
