-- 0013: NCERT line-level mastery.
-- ncert_lines     every NCERT Biology sentence (~6,900) with its tier: gold (asked 2+ times), high (in the passages that
--                 gave 80% of past questions), core (in any passage ever asked), rest. Loaded by npm run db:load-ncert.
-- question_lines  the line each question tests (auto from scripts/data/ncert_lines.py, or set by a human).
-- line_cards      fill-the-blank cards from the exact NCERT line. Drafts until an admin approves them (rule 4);
--                 students can read approved cards but never the answer column (checked on the server).
-- line_mastery    per student and line: correct / wrong counts and dates. A line is MASTERED after two real (not
--                 quick-guess) correct answers at least 3 days apart; a wrong answer resets it; mastered lines not
--                 revised for 30 days count as FADING. Written by the server only.
-- line_coverage() the signed-in student's coverage per chapter and tier (fast summary for the meter).

create table ncert_lines (
  id text primary key,                         -- '<chunk id>-l<n>', e.g. 'bio11-ch08-s8.5.4-p1-l3'
  chunk_id text not null references ncert_chunks(id) on delete cascade,
  section_id text not null references ncert_sections(id),
  chapter_id text not null references chapters(id),
  seq smallint not null,
  text text not null,
  tier text not null check (tier in ('gold', 'high', 'core', 'rest')),
  asked smallint not null default 0,           -- past questions that test this line
  last_asked smallint                          -- latest year it was asked
);
create index on ncert_lines (chapter_id, chunk_id, seq);
create index on ncert_lines (tier);
alter table ncert_lines enable row level security;
create policy "read ncert lines" on ncert_lines for select to authenticated using (true);

create table question_lines (
  question_id text not null references questions(id) on delete cascade,
  line_id text not null references ncert_lines(id) on delete cascade,
  score real,
  linked_by text not null default 'auto' check (linked_by in ('auto', 'human', 'generator')),
  primary key (question_id, line_id)
);
create index on question_lines (line_id);
alter table question_lines enable row level security;
create policy "read lines of approved questions" on question_lines for select to authenticated
  using (exists (select 1 from questions q where q.id = question_id and q.status = 'approved'));

create table line_cards (
  id uuid primary key default gen_random_uuid(),
  line_id text not null references ncert_lines(id) on delete cascade,
  prompt text not null,
  answer text not null,
  source text not null default 'auto' check (source in ('auto', 'human', 'generator')),
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (line_id, prompt)
);
create index on line_cards (status, line_id);
alter table line_cards enable row level security;
create policy "read approved cards" on line_cards for select to authenticated using (status = 'approved');
revoke select on line_cards from anon, authenticated;
grant select (id, line_id, prompt, status) on line_cards to authenticated;

create table line_mastery (
  student_id uuid not null references auth.users(id) on delete cascade,
  line_id text not null references ncert_lines(id) on delete cascade,
  correct_count smallint not null default 0,
  wrong_count smallint not null default 0,
  first_correct_at timestamptz,               -- start of the current correct streak (reset by a wrong answer)
  last_correct_at timestamptz,
  last_wrong_at timestamptz,
  mastered_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (student_id, line_id)
);
create index on line_mastery (student_id, mastered_at);
alter table line_mastery enable row level security;
create policy "read own line mastery" on line_mastery for select to authenticated using (student_id = auth.uid());

create function line_coverage()
returns table (chapter_id text, tier text, total int, practised int, mastered int, fading int)
language sql stable security invoker set search_path = public as $$
  select l.chapter_id, l.tier,
         count(*)::int,
         count(m.line_id)::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at >= now() - interval '30 days')::int,
         count(*) filter (where m.mastered_at is not null and m.last_correct_at <  now() - interval '30 days')::int
    from ncert_lines l
    left join line_mastery m on m.line_id = l.id and m.student_id = auth.uid()
   group by l.chapter_id, l.tier;
$$;
revoke execute on function line_coverage() from public, anon;
grant execute on function line_coverage() to authenticated;
