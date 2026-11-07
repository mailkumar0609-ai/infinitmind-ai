-- 0054: the AI part of each chapter's revision sheet (src/lib/agents/sheetWriter.ts), shared by all students.
-- status: pending (being written) → approved (passed the code checks and the separate checker) or failed (kept a week,
-- then tried again). Students read approved rows only.
create table if not exists chapter_sheets (
  chapter_id text primary key references chapters(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'failed')),
  version text not null,
  content jsonb,
  dropped jsonb,
  why text,
  model text,
  requested_at timestamptz not null default now(),
  generated_at timestamptz
);
alter table chapter_sheets enable row level security;
create policy "read approved sheets" on chapter_sheets for select to authenticated using (status = 'approved');
