-- InfinitMind AI — initial schema
-- Run in Supabase: Dashboard → SQL Editor → paste this file → Run (or `supabase db push` with the CLI).
-- Conventions: snake_case, timestamptz, RLS on every table.

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ─────────────────────────────────────────────────────────────
-- Syllabus: subjects → chapters → concepts
-- ─────────────────────────────────────────────────────────────
create table subjects (
  id text primary key check (id in ('physics', 'chemistry', 'botany', 'zoology')),
  name_en text not null,
  name_hi text
);

insert into subjects (id, name_en, name_hi) values
  ('physics', 'Physics', 'भौतिकी'),
  ('chemistry', 'Chemistry', 'रसायन विज्ञान'),
  ('botany', 'Botany', 'वनस्पति विज्ञान'),
  ('zoology', 'Zoology', 'प्राणी विज्ञान');

create table chapters (
  id text primary key,                       -- e.g. 'bio11-ch05' (stable, human-readable)
  subject_id text not null references subjects(id),
  ncert_class smallint not null check (ncert_class in (11, 12)),
  ncert_chapter_no smallint not null,
  name_en text not null,
  name_hi text,
  in_current_syllabus boolean not null default true,
  unique (subject_id, ncert_class, ncert_chapter_no)
);

create table concepts (
  id text primary key,                       -- e.g. 'bio11-ch05-photosystems'
  chapter_id text not null references chapters(id),
  parent_id text references concepts(id),
  name_en text not null,
  name_hi text,
  ncert_ref text,                            -- page / section reference in NCERT
  in_current_syllabus boolean not null default true,
  created_at timestamptz not null default now()
);
create index on concepts (chapter_id);

create table concept_prerequisites (
  concept_id text not null references concepts(id) on delete cascade,
  prerequisite_id text not null references concepts(id) on delete cascade,
  primary key (concept_id, prerequisite_id),
  check (concept_id <> prerequisite_id)
);

-- NCERT text chunks for retrieval (grounding question generation and explanations).
-- 1024 dims matches bge-m3 (multilingual, runs locally). Change if you switch embedding model.
create table ncert_chunks (
  id uuid primary key default gen_random_uuid(),
  chapter_id text not null references chapters(id),
  language text not null check (language in ('en', 'hi')),
  section_ref text,
  content text not null,
  embedding vector(1024),
  created_at timestamptz not null default now()
);
create index on ncert_chunks (chapter_id);

-- ─────────────────────────────────────────────────────────────
-- Past papers and questions
-- ─────────────────────────────────────────────────────────────
create table papers (
  id text primary key,                       -- e.g. '2016_NEET_main_A'
  year smallint not null check (year between 1988 and 2100),
  exam text not null,                        -- 'AIPMT', 'NEET', 'NEET-II', ...
  paper text not null default 'main',        -- 'main', 'reexam', 'phase2', ...
  set_code text,
  languages text[] not null default '{en}',
  source_file text,
  notes text,
  created_at timestamptz not null default now()
);

create table questions (
  id text primary key default gen_random_uuid()::text,  -- PYQs: '<paper_id>_q<no>'
  source text not null check (source in ('pyq', 'generated', 'manual')),
  paper_id text references papers(id),
  q_no smallint,
  section text,                              -- as printed: 'Botany', 'Zoology', 'Biology', 'Section B', ...
  subject_id text not null references subjects(id),
  chapter_id text references chapters(id),
  stem_en text not null,
  stem_hi text,
  style text not null default 'other' check (style in
    ('direct', 'assertion-reason', 'statement-based', 'match-the-column',
     'multi-statement', 'diagram', 'numerical', 'other')),
  difficulty real check (difficulty between 0 and 1),
  answer text check (answer in ('A', 'B', 'C', 'D', 'BONUS')),  -- null = key not known yet
  answer_source text,                        -- e.g. 'NTA final key 2016 code A'
  explanation_en text,
  explanation_hi text,
  ncert_ref text,
  has_diagram boolean not null default false,
  diagram_path text,                         -- path in Supabase Storage
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  needs_review boolean not null default false,
  review_reason text,
  extraction_confidence real check (extraction_confidence between 0 and 1),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source <> 'pyq' or paper_id is not null),
  check (source <> 'generated' or ncert_ref is not null)
);
create index on questions (subject_id, status);
create index on questions (paper_id);
create index on questions (chapter_id);

create table question_options (
  question_id text not null references questions(id) on delete cascade,
  label char(1) not null check (label in ('A', 'B', 'C', 'D')),
  text_en text not null,
  text_hi text,
  primary key (question_id, label)
);

create table question_concepts (
  question_id text not null references questions(id) on delete cascade,
  concept_id text not null references concepts(id),
  weight real not null default 1 check (weight > 0 and weight <= 1),
  tagged_by text not null default 'llm' check (tagged_by in ('llm', 'human')),
  verified boolean not null default false,
  primary key (question_id, concept_id)
);
create index on question_concepts (concept_id);

-- ─────────────────────────────────────────────────────────────
-- Students, tests and attempts
-- ─────────────────────────────────────────────────────────────
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi')),
  study_stage text check (study_stage in ('class11', 'class12', 'dropper')),
  target_year smallint,
  is_minor boolean,
  parental_consent_at timestamptz,           -- DPDP Act: verifiable consent for under-18s
  created_at timestamptz not null default now()
);

create table tests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('mock', 'chapter', 'daily')),
  pattern_id text not null,                  -- matches src/config/neetPattern.ts
  title text not null,
  created_for uuid references auth.users(id),  -- null = shared test
  duration_min smallint not null,
  created_at timestamptz not null default now()
);

create table test_questions (
  test_id uuid not null references tests(id) on delete cascade,
  question_id text not null references questions(id),
  position smallint not null,
  primary key (test_id, question_id),
  unique (test_id, position)
);

create table attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id),
  student_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score smallint,
  max_score smallint,
  result jsonb,                              -- full MarkingResult from the Marker agent
  coach_report jsonb
);
create index on attempts (student_id, started_at desc);

create table responses (
  attempt_id uuid not null references attempts(id) on delete cascade,
  question_id text not null references questions(id),
  chosen char(1) check (chosen in ('A', 'B', 'C', 'D')),
  time_taken_sec integer check (time_taken_sec >= 0),
  confidence real check (confidence between 0 and 1),
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table concept_mastery (
  student_id uuid not null references auth.users(id) on delete cascade,
  concept_id text not null references concepts(id),
  mastery real not null default 0.3 check (mastery between 0 and 1),
  attempts_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, concept_id)
);

-- ─────────────────────────────────────────────────────────────
-- Forecasts (written by the offline Python model)
-- ─────────────────────────────────────────────────────────────
create table forecasts (
  id bigint generated always as identity primary key,
  model_version text not null,
  target_year smallint not null,
  concept_id text not null references concepts(id),
  probability real not null check (probability between 0 and 1),
  expected_questions real,
  created_at timestamptz not null default now(),
  unique (model_version, target_year, concept_id)
);

-- Keep updated_at fresh on questions
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger questions_updated_at before update on questions
  for each row execute function set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- Content tables: anyone signed in can read; only the service role (server, scripts) writes.
-- Student tables: each student sees and writes only their own rows.
-- ─────────────────────────────────────────────────────────────
alter table subjects enable row level security;
alter table chapters enable row level security;
alter table concepts enable row level security;
alter table concept_prerequisites enable row level security;
alter table ncert_chunks enable row level security;
alter table papers enable row level security;
alter table questions enable row level security;
alter table question_options enable row level security;
alter table question_concepts enable row level security;
alter table profiles enable row level security;
alter table tests enable row level security;
alter table test_questions enable row level security;
alter table attempts enable row level security;
alter table responses enable row level security;
alter table concept_mastery enable row level security;
alter table forecasts enable row level security;

create policy "read syllabus" on subjects for select to authenticated using (true);
create policy "read chapters" on chapters for select to authenticated using (true);
create policy "read concepts" on concepts for select to authenticated using (true);
create policy "read prerequisites" on concept_prerequisites for select to authenticated using (true);
create policy "read forecasts" on forecasts for select to authenticated using (true);

-- Students only ever see APPROVED questions.
create policy "read approved questions" on questions for select to authenticated
  using (status = 'approved');
create policy "read options of approved questions" on question_options for select to authenticated
  using (exists (select 1 from questions q where q.id = question_id and q.status = 'approved'));

create policy "own profile" on profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "read own or shared tests" on tests for select to authenticated
  using (created_for is null or created_for = auth.uid());
create policy "read questions of visible tests" on test_questions for select to authenticated
  using (exists (select 1 from tests t where t.id = test_id
                 and (t.created_for is null or t.created_for = auth.uid())));

-- Students can start attempts and read them; scores are written by the server (service role)
-- so a student can never edit their own marks.
create policy "read own attempts" on attempts for select to authenticated
  using (student_id = auth.uid());
create policy "start own attempts" on attempts for insert to authenticated
  with check (student_id = auth.uid() and score is null and result is null and submitted_at is null);

create policy "read own responses" on responses for select to authenticated
  using (exists (select 1 from attempts a where a.id = attempt_id and a.student_id = auth.uid()));
create policy "answer while attempt is open" on responses for insert to authenticated
  with check (exists (select 1 from attempts a where a.id = attempt_id
                      and a.student_id = auth.uid() and a.submitted_at is null));
create policy "change answer while attempt is open" on responses for update to authenticated
  using (exists (select 1 from attempts a where a.id = attempt_id
                 and a.student_id = auth.uid() and a.submitted_at is null))
  with check (exists (select 1 from attempts a where a.id = attempt_id
                      and a.student_id = auth.uid() and a.submitted_at is null));
create policy "own mastery" on concept_mastery for select to authenticated
  using (student_id = auth.uid());
