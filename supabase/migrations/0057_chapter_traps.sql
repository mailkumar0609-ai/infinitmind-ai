-- 0057: each chapter's top misunderstandings — the mistake map's traps grouped into the 5–15 that NEET keeps testing,
-- each with the right idea that fixes it and the past questions behind it (src/lib/agents/trapClusters.ts). Written by
-- AI, checked by code and a second AI; rebuilt when the chapter's traps grow by a quarter.
create table if not exists chapter_traps (
  chapter_id text primary key references chapters(id) on delete cascade,
  version text not null,
  status text not null check (status in ('approved', 'failed')),
  groups jsonb,
  traps_count int not null,
  why text,
  model text,
  built_at timestamptz not null default now()
);
alter table chapter_traps enable row level security;
create policy "read approved chapter traps" on chapter_traps for select to authenticated using (status = 'approved');
