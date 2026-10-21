-- 0015: NCERT reading order (line-level forecast).
-- line_forecasts   every NCERT line ranked for the next exam by scripts/forecast/line_forecast.py ("mix" of line,
--                  paragraph and section question density; weights chosen on 2017-2021, checked on 2022-2026).
--                  read_pct = share of NCERT words read once this line is finished, so read_pct <= 10 is the top 10%.
--                  These are high-probability lines to read first, not predicted questions. Loaded by
--                  npm run db:load-ncert.
-- read_first_progress(model, year, budget)  the signed-in student's mastery of the read-first lines, per chapter.

create table line_forecasts (
  model_version text not null,
  target_year smallint not null,
  line_id text not null references ncert_lines(id) on delete cascade,
  rank int not null,
  score real not null,
  read_pct real not null check (read_pct >= 0 and read_pct <= 100),
  primary key (model_version, target_year, line_id)
);
create index on line_forecasts (model_version, target_year, read_pct);
alter table line_forecasts enable row level security;
create policy "read line forecasts" on line_forecasts for select to authenticated using (true);

create function read_first_progress(p_model text, p_year smallint, p_budget real)
returns table (chapter_id text, total int, practised int, mastered int, fading int)
language sql stable security invoker set search_path = public as $$
  select l.chapter_id,
         count(*)::int,
         count(m.line_id)::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at >= now() - interval '30 days')::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at <  now() - interval '30 days')::int
    from line_forecasts f
    join ncert_lines l on l.id = f.line_id
    left join line_mastery m on m.line_id = l.id and m.student_id = auth.uid()
   where f.model_version = p_model and f.target_year = p_year and f.read_pct <= p_budget
   group by l.chapter_id;
$$;
revoke execute on function read_first_progress(text, smallint, real) from public, anon;
grant execute on function read_first_progress(text, smallint, real) to authenticated;
