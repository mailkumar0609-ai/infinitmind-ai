-- 0068: IIT-JEE / JEE Advanced past papers (2007-2026) for JEE students.
-- * exam 'jee-advanced' on questions and tests. profiles.exam stays 'jee-main' for every IIT-JEE student: they see both.
-- * One-or-more-correct questions: questions.multi_correct (students may read it) and questions.answer_multi, the
--   official key: labels joined by ',' and alternatives joined by '|' ('A,D' or 'A,D|D' when IIT accepted either).
-- * Marks differ by year and section: marks_correct / marks_wrong / marks_partial (+1 per correct option when only
--   correct options are chosen). Null marks = the test pattern's marks.
-- * answer_numeric may now combine values and ranges: '0.5..0.5|3.13..3.15'.
-- * responses.chosen_multi: the options a student ticked ('A,C').
alter table questions drop constraint questions_exam_check;
alter table questions add constraint questions_exam_check check (exam in ('neet', 'jee-main', 'jee-advanced'));
alter table tests drop constraint tests_exam_check;
alter table tests add constraint tests_exam_check check (exam in ('neet', 'jee-main', 'jee-advanced'));
alter table questions drop constraint questions_maths_is_jee_check;
alter table questions add constraint questions_maths_is_jee_check
  check (subject_id <> 'mathematics' or exam in ('jee-main', 'jee-advanced'));

alter table questions drop constraint questions_answer_numeric_check;
alter table questions add constraint questions_answer_numeric_check check (
  answer_numeric ~ '^-?[0-9]+(\.[0-9]+)?(\.\.-?[0-9]+(\.[0-9]+)?)?(\|-?[0-9]+(\.[0-9]+)?(\.\.-?[0-9]+(\.[0-9]+)?)?)*$');

alter table questions
  add column multi_correct boolean not null default false,
  add column answer_multi text check (answer_multi ~ '^[A-D](,[A-D]){0,3}(\|[A-D](,[A-D]){0,3})*$'),
  add column marks_correct smallint check (marks_correct between 1 and 12),
  add column marks_wrong smallint check (marks_wrong between -4 and 0),
  add column marks_partial boolean not null default false;
alter table questions add constraint questions_multi_key_check
  check (answer_multi is null or (multi_correct and answer is null and answer_numeric is null));
alter table questions add constraint questions_marks_pair_check check ((marks_correct is null) = (marks_wrong is null));
grant select (multi_correct, marks_correct, marks_wrong, marks_partial) on questions to authenticated;

alter table responses add column chosen_multi text check (chosen_multi ~ '^[A-D](,[A-D]){0,3}$');
alter table responses drop constraint responses_one_answer_kind_check;
alter table responses add constraint responses_one_answer_kind_check
  check (num_nonnulls(chosen, numeric_answer, chosen_multi) <= 1);
grant insert (chosen_multi), update (chosen_multi) on responses to authenticated;

drop policy "read approved questions" on questions;
create policy "read approved questions" on questions for select to authenticated
  using (status = 'approved' and (exam = public.my_exam() or (exam = 'jee-advanced' and public.my_exam() = 'jee-main')));
