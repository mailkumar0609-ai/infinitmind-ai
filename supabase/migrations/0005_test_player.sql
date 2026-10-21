-- 0005: S9 test player.
-- 1. Students can no longer read answer keys or explanations (they could, through the API, during a test).
-- 2. responses.marked_for_review; answered_at always set by the server clock.
-- 3. A student may hold at most one open attempt per test, may only start tests they can see, and cannot choose
--    their own start time (the timer is server-side: started_at + tests.duration_min).
-- 4. Answers are accepted only while the attempt is open and in time (+2 min grace for slow networks), and only
--    for questions that belong to that attempt's test.
-- Submitting (setting submitted_at) is done by the server with the service role (S10 marks it at the same time).

-- ── 1. hide answers ───────────────────────────────────────────────────────
revoke select on questions from anon, authenticated;
grant select (id, source, paper_id, q_no, section, subject_id, chapter_id, stem_en, stem_hi, style, difficulty,
              ncert_ref, has_diagram, diagram_path, status)
  on questions to authenticated;

-- ── 2. responses ──────────────────────────────────────────────────────────
alter table responses add column marked_for_review boolean not null default false;

create function responses_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.answered_at := now();
  return new;
end $$;
create trigger responses_touch before insert or update on responses
  for each row execute function responses_touch();

-- ── 3. attempts ───────────────────────────────────────────────────────────
-- If a student somehow has several open attempts for one test, keep the newest open and close the others first.
update attempts a set submitted_at = now()
 where a.submitted_at is null
   and exists (select 1 from attempts b where b.test_id = a.test_id and b.student_id = a.student_id
                 and b.submitted_at is null and b.started_at > a.started_at);
create unique index attempts_one_open_per_test on attempts (test_id, student_id) where submitted_at is null;

revoke insert, update, delete on attempts from anon, authenticated;
grant insert (test_id, student_id) on attempts to authenticated;   -- started_at, score, result: server/defaults only

drop policy "start own attempts" on attempts;
create policy "start own attempts" on attempts for insert to authenticated
  with check (student_id = auth.uid() and score is null and result is null and submitted_at is null
              and can_track(auth.uid())
              and exists (select 1 from tests t where t.id = test_id
                          and (t.created_for is null or t.created_for = auth.uid())));

-- ── 4. answer only while the clock runs, only for questions of the test ───
create function attempt_accepts(p_attempt uuid, p_question text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from attempts a
      join tests t on t.id = a.test_id
      join test_questions tq on tq.test_id = a.test_id and tq.question_id = p_question
     where a.id = p_attempt
       and a.student_id = auth.uid()
       and a.submitted_at is null
       and now() <= a.started_at + make_interval(mins => t.duration_min) + interval '2 minutes');
$$;
revoke execute on function attempt_accepts(uuid, text) from public, anon;
grant execute on function attempt_accepts(uuid, text) to authenticated, service_role;

revoke insert, update, delete on responses from anon, authenticated;
grant insert (attempt_id, question_id, chosen, time_taken_sec, confidence, marked_for_review) on responses to authenticated;
-- attempt_id/question_id are listed because PostgREST upserts rewrite the conflict columns; RLS (attempt_accepts)
-- still checks every new row, so a response can never move outside the student's own open attempt and test.
grant update (attempt_id, question_id, chosen, time_taken_sec, confidence, marked_for_review) on responses to authenticated;

drop policy "answer while attempt is open" on responses;
create policy "answer while attempt is open" on responses for insert to authenticated
  with check (can_track(auth.uid()) and attempt_accepts(attempt_id, question_id));
drop policy "change answer while attempt is open" on responses;
create policy "change answer while attempt is open" on responses for update to authenticated
  using (attempt_accepts(attempt_id, question_id))
  with check (can_track(auth.uid()) and attempt_accepts(attempt_id, question_id));
