-- 0038: search the "beyond NCERT" depth passages (OpenStax, CC BY-NC-SA 4.0, rule 6) so the doubt tutor, the guided
-- tutor and the photo option judge can use them when NCERT alone does not cover a doubt. Keyword search only; a passage
-- must share at least 3 distinct search words with the query (stops weak one-word matches). Server-side (service role).

alter table depth_passages
  add column if not exists fts tsvector generated always as (to_tsvector('english', coalesce(section, '') || ' ' || content)) stored;
create index if not exists depth_passages_fts on depth_passages using gin (fts);

create or replace function search_depth(p_query text, p_limit int default 3)
returns table (id text, chapter_id text, section text, content text, credit text, url text, score real)
language sql stable security definer set search_path = public as $$
  with q as (
    select array(select distinct lexeme from unnest(to_tsvector('english', left(coalesce(p_query, ''), 500)))) as words
  ), tq as (
    select to_tsquery('english', array_to_string(words, ' | ')) as query, words from q where cardinality(words) > 0
  )
  select d.id, d.chapter_id, d.section, d.content, d.credit, d.url, ts_rank_cd(d.fts, tq.query)::real as score
    from depth_passages d, tq
   where d.fts @@ tq.query
     and (select count(*) from unnest(tsvector_to_array(d.fts)) l where l = any(tq.words)) >= least(3, cardinality(tq.words))
   order by score desc
   limit least(greatest(coalesce(p_limit, 3), 1), 10);
$$;
revoke execute on function search_depth(text, int) from public, anon, authenticated;
grant execute on function search_depth(text, int) to service_role;
