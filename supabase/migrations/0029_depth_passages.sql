-- Depth passages beyond NCERT (founder decision 2026-10-29, CLAUDE.md rule 6): OpenStax book passages mapped to an
-- NCERT chapter (scripts/data/openstax.py → npm run db:load-openstax). Every row carries its credit line and link,
-- shown wherever the text is used. Read-only for signed-in students; written only by the loader (service role).
create table depth_passages (
  id text primary key,
  source text not null check (source in ('openstax')),
  subject_group text not null check (subject_group in ('physics', 'chemistry', 'biology')),
  chapter_id text not null references chapters(id) on delete cascade,
  book text not null,
  section text not null,
  seq int not null,
  content text not null,
  url text not null,
  credit text not null,
  match_score real not null,
  created_at timestamptz not null default now()
);
create index depth_passages_chapter on depth_passages (chapter_id, seq);

alter table depth_passages enable row level security;
create policy depth_passages_read on depth_passages for select to authenticated using (true);
grant select on depth_passages to authenticated;
