-- 0026: meaning-based NCERT search (embeddings) for the search page and the doubt tutor.
--
-- 1. ncert_chunks.embedding becomes vector(384): Supabase's built-in gte-small model (Edge Function `embed`,
--    supabase/functions/embed). The old vector(1024) column was never filled. embedded_hash = md5 of the text that
--    was embedded, so a passage whose text changes is embedded again.
-- 2. chunks_to_embed(): the passages still to embed (service role only).
-- 3. A random backfill secret lives in Vault (nobody types or sees it); the function checks it with
--    embed_backfill_secret_ok() (service role only).
-- 4. pg_cron calls the function every 2 minutes, only while passages are waiting. It reads the project URL and the
--    public anon key from Vault entries `project_url` and `anon_key` (set once per project, not in this file).
-- 5. search_ncert_hybrid(): keyword (search_ncert) + meaning (cosine) results fused by reciprocal rank. Without an
--    embedding it is the keyword search; meaning hits below p_min_sim are ignored, so nonsense finds nothing.

alter table ncert_chunks drop column embedding;
alter table ncert_chunks add column embedding vector(384), add column embedded_hash text;
create index ncert_chunks_embedding_idx on ncert_chunks using hnsw (embedding vector_cosine_ops);

create function chunks_to_embed(p_limit int default 12)
returns table(id text, heading text, content text, hash text)
language sql stable security definer set search_path = public as $$
  select c.id, c.heading, c.content, md5(coalesce(c.heading, '') || E'\n' || c.content)
    from ncert_chunks c
   where c.embedding is null or c.embedded_hash is distinct from md5(coalesce(c.heading, '') || E'\n' || c.content)
   order by c.id
   limit least(greatest(coalesce(p_limit, 12), 1), 50);
$$;
revoke execute on function chunks_to_embed(int) from public, anon, authenticated;
grant execute on function chunks_to_embed(int) to service_role;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'embed_backfill_secret',
                           'Lets pg_cron trigger the embed Edge Function backfill (migration 0026)');

create function embed_backfill_secret_ok(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p, '') <> '' and exists (
    select 1 from vault.decrypted_secrets where name = 'embed_backfill_secret' and decrypted_secret = p);
$$;
revoke execute on function embed_backfill_secret_ok(text) from public, anon, authenticated;
grant execute on function embed_backfill_secret_ok(text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('embed-ncert-chunks', '*/2 * * * *', $cron$
  select net.http_post(
           url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/embed',
           headers := jsonb_build_object(
             'Content-Type', 'application/json',
             'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
             'x-backfill-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'embed_backfill_secret')),
           body := '{"mode":"backfill","limit":12}'::jsonb,
           timeout_milliseconds := 60000)
   where exists (select 1 from public.chunks_to_embed(1))
     and exists (select 1 from vault.decrypted_secrets where name = 'project_url');
$cron$);

create function search_ncert_hybrid(p_query text, p_embedding vector(384) default null, p_chapter text default null,
                                    p_limit int default 8, p_min_sim real default 0.80)
returns table(id text, chapter_id text, section_id text, heading text, content text, rank real)
language sql stable set search_path = public as $$
  with kw as (
    select s.id, row_number() over (order by s.rank desc, s.id) as r
      from search_ncert(p_query, p_chapter, 20) s
  ),
  vec as (
    select v.id, row_number() over (order by v.dist, v.id) as r
      from (select c.id, c.embedding <=> p_embedding as dist
              from ncert_chunks c
             where p_embedding is not null and c.embedding is not null
               and (p_chapter is null or c.chapter_id = p_chapter)
             order by c.embedding <=> p_embedding
             limit 20) v
     where 1 - v.dist >= p_min_sim
  ),
  fused as (
    select u.id, sum(1.0 / (60 + u.r)) as score from (select * from kw union all select * from vec) u group by u.id
  )
  select c.id, c.chapter_id, c.section_id, c.heading, c.content, f.score::real
    from fused f join ncert_chunks c on c.id = f.id
   order by f.score desc, c.id
   limit least(greatest(coalesce(p_limit, 8), 1), 20);
$$;
