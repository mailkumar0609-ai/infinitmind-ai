-- 0023: hot paragraphs — every NCERT paragraph NEET has asked before, in reading order (scripts/forecast/paragraph_plan.py).
--
-- Why: in Biology the setter picks a new line of an already-asked paragraph about as often as an old line (2022-2026:
-- 40% / 40% of questions), so students study whole paragraphs. paragraph_forecasts holds, per model and target year,
-- each asked-before paragraph with its rank, the share of the subject's NCERT words read once it is finished
-- (read_pct), how many past questions touched it, and the NCERT figures it introduces (caption + labels).
-- Kinds 'paragraph', 'paragraph_physics', 'paragraph_chemistry' in active_models point at the model in use.
-- These are high-probability paragraphs to study first, not predicted questions. Loaded by npm run db:load-forecasts.
-- hot_paragraph_progress(model, year)  the signed-in student's mastery of the lines of those paragraphs, per chapter.

create table paragraph_forecasts (
  model_version text not null,
  target_year smallint not null,
  chunk_id text not null references ncert_chunks(id) on delete cascade,
  chapter_id text not null,
  rank int not null,
  score real not null,
  read_pct real not null check (read_pct >= 0 and read_pct <= 100),
  asked int not null,
  last_asked smallint,
  figures jsonb not null default '[]'::jsonb,
  primary key (model_version, target_year, chunk_id)
);
create index on paragraph_forecasts (model_version, target_year, chapter_id);
alter table paragraph_forecasts enable row level security;
create policy "read paragraph forecasts" on paragraph_forecasts for select to authenticated using (true);

alter table active_models drop constraint if exists active_models_kind_check;
alter table active_models add constraint active_models_kind_check check (kind in (
  'concept', 'section', 'line', 'paragraph',
  'concept_physics', 'section_physics', 'line_physics', 'paragraph_physics',
  'concept_chemistry', 'section_chemistry', 'line_chemistry', 'paragraph_chemistry'
));

create function hot_paragraph_progress(p_model text, p_year smallint)
returns table (chapter_id text, paragraphs int, total int, practised int, mastered int, fading int)
language sql stable security invoker set search_path = public as $$
  select f.chapter_id,
         count(distinct f.chunk_id)::int,
         count(l.id)::int,
         count(m.line_id)::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at >= now() - interval '30 days')::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at <  now() - interval '30 days')::int
    from paragraph_forecasts f
    join ncert_lines l on l.chunk_id = f.chunk_id
    left join line_mastery m on m.line_id = l.id and m.student_id = auth.uid()
   where f.model_version = p_model and f.target_year = p_year
   group by f.chapter_id;
$$;
revoke execute on function hot_paragraph_progress(text, smallint) from public, anon;
grant execute on function hot_paragraph_progress(text, smallint) to authenticated;
