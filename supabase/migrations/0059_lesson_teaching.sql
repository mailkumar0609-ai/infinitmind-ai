-- 0059: the AI teacher's teaching layer for each approved lesson: two more ways to explain each teaching point
-- (an everyday analogy and tiny steps), written only from the lesson's sources and fact-checked like the lesson
-- (src/lib/agents/teachingLayer.ts). Variants that fail are dropped; the layer is live when most points keep one.
create table if not exists lesson_teaching (
  lesson_id uuid primary key references lessons(id) on delete cascade,
  version text not null,
  status text not null check (status in ('approved', 'failed')),
  variants jsonb,
  why text,
  model text,
  created_at timestamptz not null default now()
);
alter table lesson_teaching enable row level security;
create policy "read approved teaching layers" on lesson_teaching for select to authenticated using (status = 'approved');
