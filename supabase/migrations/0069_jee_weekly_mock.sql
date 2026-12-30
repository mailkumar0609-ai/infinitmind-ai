-- Weekly all-India mock for JEE Main students too: one per exam and week (was: one per week, NEET only).
alter table weekly_mocks add column exam text not null default 'neet' check (exam in ('neet', 'jee-main'));
alter table weekly_mocks drop constraint weekly_mocks_week_start_key;
alter table weekly_mocks add constraint weekly_mocks_week_exam_key unique (week_start, exam);
