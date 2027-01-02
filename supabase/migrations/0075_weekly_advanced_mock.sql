-- 0075: weekly all-India mock for JEE Advanced: two papers (test_id = Paper 1, test2_id = Paper 2); a result counts once both are submitted in the week.
alter table weekly_mocks add column test2_id uuid references tests(id) on delete cascade;
alter table weekly_mocks drop constraint weekly_mocks_exam_check;
alter table weekly_mocks add constraint weekly_mocks_exam_check check (exam in ('neet', 'jee-main', 'jee-advanced'));
alter table weekly_mocks add constraint weekly_mocks_two_papers check ((exam = 'jee-advanced') = (test2_id is not null));
