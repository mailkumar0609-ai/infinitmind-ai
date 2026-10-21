-- 0007: S12 NCERT search.
-- 1. ncert_chunks (empty until now) gets stable text ids ('bio11-ch05-s5.2-p1'), its NCERT section, order, heading,
--    word count, and a full-text index (heading weighted above body). The embedding column stays for later
--    semantic search (bge-m3); full-text search needs no model.
-- 2. question_chunks: the NCERT passage(s) each past-paper question tests (scripts/data/ncert_chunks.py).
-- 3. search_ncert(query, chapter, limit): any-word full-text search, best passages first.
-- NCERT text is readable by signed-in students; links only for approved questions.

alter table ncert_chunks alter column id drop default;
alter table ncert_chunks alter column id type text using id::text;
alter table ncert_chunks
  add column section_id text references ncert_sections(id),
  add column seq smallint,
  add column heading text,
  add column word_count smallint,
  add column fts tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(heading, '')), 'A') ||
    setweight(to_tsvector('english'::regconfig, content), 'B')
  ) stored;
create index ncert_chunks_fts_idx on ncert_chunks using gin (fts);
create index ncert_chunks_section_idx on ncert_chunks (section_id, seq);

create policy "read ncert chunks" on ncert_chunks for select to authenticated using (true);

create table question_chunks (
  question_id text not null references questions(id) on delete cascade,
  chunk_id text not null references ncert_chunks(id) on delete cascade,
  rank smallint not null check (rank between 1 and 3),
  score real,
  linked_by text not null default 'auto' check (linked_by in ('auto', 'human')),
  primary key (question_id, chunk_id)
);
create index on question_chunks (chunk_id);
alter table question_chunks enable row level security;
create policy "read passages of approved questions" on question_chunks for select to authenticated
  using (exists (select 1 from questions q where q.id = question_id and q.status = 'approved'));

create function search_ncert(p_query text, p_chapter text default null, p_limit int default 5)
returns table (id text, chapter_id text, section_id text, heading text, content text, rank real)
language sql stable security invoker set search_path = public as $$
  with q as (
    -- any of the query's words (an AND query of a whole question stem almost never matches)
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as tsq
      from unnest(tsvector_to_array(to_tsvector('english', left(coalesce(p_query, ''), 500)))) as lexeme
  )
  select c.id, c.chapter_id, c.section_id, c.heading, c.content, ts_rank_cd(c.fts, q.tsq, 1)::real
    from ncert_chunks c, q
   where q.tsq is not null
     and c.fts @@ q.tsq
     and (p_chapter is null or c.chapter_id = p_chapter)
   order by 6 desc, c.id
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;
revoke execute on function search_ncert(text, text, int) from public, anon;
grant execute on function search_ncert(text, text, int) to authenticated, service_role;
