-- 0002: NCERT sections, question → section links, and section-level forecasts (study order).
-- Sections come from the rationalised NCERT Biology textbooks (2026-27 reprint), split at numbered headings
-- by scripts/data/ncert_sections.py. Section text itself goes to ncert_chunks (section_ref = section id) later.

create table ncert_sections (
  id text primary key,                        -- e.g. 'bio12-ch06-s6.4'
  chapter_id text not null references chapters(id),
  section_no text not null,                   -- as printed: '6.4', '5.2.1'
  title_en text not null,
  word_count integer not null check (word_count >= 0),
  in_current_syllabus boolean not null default true,
  created_at timestamptz not null default now(),
  unique (chapter_id, section_no)
);
create index on ncert_sections (chapter_id);

create table question_sections (
  question_id text not null references questions(id) on delete cascade,
  section_id text not null references ncert_sections(id),
  score real,                                 -- similarity score of the automatic match
  mapped_by text not null default 'auto' check (mapped_by in ('auto', 'human')),
  verified boolean not null default false,
  primary key (question_id, section_id)
);
create index on question_sections (section_id);

create table section_forecasts (
  id bigint generated always as identity primary key,
  model_version text not null,
  target_year smallint not null,
  section_id text not null references ncert_sections(id),
  probability real not null check (probability between 0 and 1),   -- P(at least one question)
  expected_questions real not null,                                 -- in a 90-question Biology paper
  questions_per_1000_words real not null,                           -- density: what the study order sorts by
  study_rank integer not null check (study_rank > 0),
  cumulative_word_share real not null check (cumulative_word_share between 0 and 1),
  created_at timestamptz not null default now(),
  unique (model_version, target_year, section_id),
  unique (model_version, target_year, study_rank)
);

alter table ncert_sections enable row level security;
alter table question_sections enable row level security;
alter table section_forecasts enable row level security;

create policy "read ncert sections" on ncert_sections for select to authenticated using (true);
create policy "read question sections of approved questions" on question_sections for select to authenticated
  using (exists (select 1 from questions q where q.id = question_id and q.status = 'approved'));
create policy "read section forecasts" on section_forecasts for select to authenticated using (true);
