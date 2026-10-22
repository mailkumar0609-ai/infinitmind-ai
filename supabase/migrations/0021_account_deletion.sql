-- 0021: deleting an account must always work (DPDP Act: right to erasure; profile → "Delete my account").
-- Found in the 2026-10-23 test run: a student with any personal test (every daily mission, chapter test or built
-- mock creates one) could not be deleted, because tests.created_for referenced auth.users without an ON DELETE rule.
-- Personal tests belong to the student and go with the account (their questions list goes too; their attempts are
-- already deleted with the account). questions.reviewed_by (an admin who approved a question) is cleared instead,
-- so an admin can also delete their account without removing questions.

alter table tests drop constraint tests_created_for_fkey;
alter table tests add constraint tests_created_for_fkey
  foreign key (created_for) references auth.users(id) on delete cascade;

alter table questions drop constraint questions_reviewed_by_fkey;
alter table questions add constraint questions_reviewed_by_fkey
  foreign key (reviewed_by) references auth.users(id) on delete set null;
