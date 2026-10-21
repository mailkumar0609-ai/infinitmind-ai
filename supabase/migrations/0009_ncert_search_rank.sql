-- 0009: better ranking for search_ncert. With the full books loaded, ts_rank_cd let a passage that repeats one
-- word beat the passage that matches most of the query (an HIV/AIDS question ranked "3.4 STIs" above "7.3 AIDS").
-- New order: number of different query words the passage contains, then ts_rank. On 5 sample questions this put
-- the right section first in 5/5 (old: 3/5).

create or replace function search_ncert(p_query text, p_chapter text default null, p_limit int default 5)
returns table (id text, chapter_id text, section_id text, heading text, content text, rank real)
language sql stable security invoker set search_path = public as $$
  with words as (
    select distinct lexeme from unnest(tsvector_to_array(to_tsvector('english', left(coalesce(p_query, ''), 500)))) as lexeme
  ),
  q as (
    select to_tsquery('english', string_agg(quote_literal(lexeme), ' | ')) as tsq from words
  )
  select c.id, c.chapter_id, c.section_id, c.heading, c.content,
         ((select count(*) from words w where c.fts @@ to_tsquery('english', quote_literal(w.lexeme)))
           + ts_rank(c.fts, q.tsq, 1))::real
    from ncert_chunks c, q
   where q.tsq is not null
     and c.fts @@ q.tsq
     and (p_chapter is null or c.chapter_id = p_chapter)
   order by 6 desc, c.id
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;
revoke execute on function search_ncert(text, text, int) from public, anon;
grant execute on function search_ncert(text, text, int) to authenticated, service_role;
