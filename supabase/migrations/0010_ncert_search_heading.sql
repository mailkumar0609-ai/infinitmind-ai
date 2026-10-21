-- 0010: search_ncert ranking, second step: + half a point for each query word in the passage's section heading,
-- so the section named after the topic wins ("double fertilisation" -> "1.3 Double Fertilisation", not the chapter
-- introduction that mentions it). Order is now: query words matched, + 0.5 x query words in the heading, + ts_rank.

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
           + 0.5 * (select count(*) from words w
                     where to_tsvector('english', coalesce(c.heading, '')) @@ to_tsquery('english', quote_literal(w.lexeme)))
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
