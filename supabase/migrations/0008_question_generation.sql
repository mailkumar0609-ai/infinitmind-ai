-- 0008: S13 question generator + review.
-- question_generation: how each generated draft was made (passage, model, prompt version, evidence, checks, tokens)
-- and how it was reviewed. Written and read only by the server (service role) for admins: no student policies.
-- question_chunks.linked_by gains 'generator' (the passage a generated question was written from), so reloading
-- automatic links (scripts/db/load_ncert.mjs deletes linked_by = 'auto') keeps them.

create table question_generation (
  question_id text primary key references questions(id) on delete cascade,
  chunk_id text not null references ncert_chunks(id),
  model text not null,
  prompt_version text not null,
  evidence text not null,
  checks jsonb not null default '{}'::jsonb,      -- {warnings: [...], solverAnswer: 'B' | null}
  input_tokens integer,
  output_tokens integer,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_decision text check (review_decision in ('approved', 'rejected')),
  review_note text
);
create index question_generation_pending_idx on question_generation (created_at) where reviewed_at is null;
alter table question_generation enable row level security;

alter table question_chunks drop constraint question_chunks_linked_by_check;
alter table question_chunks add constraint question_chunks_linked_by_check
  check (linked_by in ('auto', 'human', 'generator'));
