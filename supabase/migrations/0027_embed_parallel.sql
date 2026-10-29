-- 0027: the embed backfill in parallel slices. One Edge Function call embeds only ~7 passages before it reaches the
-- function's compute limit, so pg_cron now fires 10 calls a minute, each on its own slice of passages (5 each, about
-- 50 a minute), and only while passages are waiting. chunks_to_embed() takes the slice (p_part of p_parts).

drop function chunks_to_embed(int);
create function chunks_to_embed(p_limit int default 5, p_part int default 0, p_parts int default 1)
returns table(id text, heading text, content text, hash text)
language sql stable security definer set search_path = public as $$
  select c.id, c.heading, c.content, md5(coalesce(c.heading, '') || E'\n' || c.content)
    from ncert_chunks c
   where (c.embedding is null or c.embedded_hash is distinct from md5(coalesce(c.heading, '') || E'\n' || c.content))
     and (coalesce(p_parts, 1) <= 1 or abs(hashtext(c.id)) % p_parts = p_part)
   order by c.id
   limit least(greatest(coalesce(p_limit, 5), 1), 50);
$$;
revoke execute on function chunks_to_embed(int, int, int) from public, anon, authenticated;
grant execute on function chunks_to_embed(int, int, int) to service_role;

select cron.unschedule('embed-ncert-chunks');
select cron.schedule('embed-ncert-chunks', '* * * * *', $cron$
  select net.http_post(
           url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/embed',
           headers := jsonb_build_object(
             'Content-Type', 'application/json',
             'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key'),
             'x-backfill-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'embed_backfill_secret')),
           body := jsonb_build_object('mode', 'backfill', 'limit', 5, 'part', p, 'parts', 10),
           timeout_milliseconds := 60000)
    from generate_series(0, 9) p
   where exists (select 1 from public.chunks_to_embed(1, p, 10))
     and exists (select 1 from vault.decrypted_secrets where name = 'project_url');
$cron$);
