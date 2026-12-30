-- 0067: JEE Main past papers (stage 3). NTA prints every JEE Main question as a picture, so the question is shown
-- exactly as printed instead of being retyped: questions.picture_only = the picture (diagram_path, and
-- diagram_path_hi for the Hindi version) holds the whole question with its options labelled (A)-(D); option rows
-- exist with empty text. AI features must skip picture_only questions (they cannot read the question from text).
-- tests.exam: shared past-paper tests are listed only to students of that exam.
alter table questions add column picture_only boolean not null default false;
alter table questions add column diagram_path_hi text;
alter table questions add constraint questions_picture_only_check check (not picture_only or diagram_path is not null);
grant select (picture_only, diagram_path_hi) on questions to authenticated;
alter table tests add column exam text not null default 'neet' check (exam in ('neet', 'jee-main'));
