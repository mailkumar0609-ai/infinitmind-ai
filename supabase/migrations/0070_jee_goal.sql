-- 0070: JEE Advanced as a goal of its own. profiles.exam stays 'jee-main' for every IIT-JEE student (they read both exams'
-- questions); jee_goal says what their plan, missions, target score and estimate are about. Everyone starts with 'main'.
alter table profiles add column jee_goal text not null default 'main' check (jee_goal in ('main', 'advanced'));
grant insert (jee_goal), update (jee_goal) on profiles to authenticated;
