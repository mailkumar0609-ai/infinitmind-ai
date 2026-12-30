-- JEE Main official past papers (stage 3). Safe to re-run. Source: data/processed/jee_main_questions.json, built by scripts/extract/jee/ (see its README)
-- from NTA question papers and NTA final keys.
-- Step 1 fetches the file with pg_net (the repo is public); step 2, a few seconds later, loads it.
--
-- 1:  select net.http_get('https://raw.githubusercontent.com/mailkumar0609-ai/infinitmind-ai/<commit>/data/processed/jee_main_questions.json');
-- 2:  replace :request_id and run the rest in one transaction.

create temp table j on commit drop as
select x->>'p' as p, (x->>'n')::int as n, x->>'s' as s, x->>'c' as c, x->>'a' as a, x->>'k' as k, (x->>'h')::int as h,
       substr(x->>'p', 1, 4)::int as yr, substr(x->>'p', 15) as slot,
       to_char(make_date(substr(x->>'p', 1, 4)::int, substr(x->>'p', 15, 2)::int, substr(x->>'p', 17, 2)::int), 'FMDD Mon YYYY') as day,
       right(x->>'p', 1) as shift
  from net._http_response r, jsonb_array_elements(r.content::jsonb) x
 where r.id = :request_id and r.status_code = 200;

insert into papers (id, year, exam, paper, set_code, languages, source_file, notes)
select p, min(yr), 'JEE Main', min(slot), null, case when max(h) = 1 then array['en','hi'] else array['en'] end,
       'NTA B.Tech paper ' || min(day) || ' Shift ' || min(shift), 'Official NTA paper; answers from the NTA final key by question ID'
  from j group by p
on conflict (id) do nothing;

insert into questions (id, source, exam, paper_id, q_no, section, subject_id, chapter_id, stem_en, stem_hi, stem_hi_source, style, answer,
                       answer_numeric, answer_source, key_status, has_diagram, picture_only, diagram_path, diagram_path_hi, status, needs_review)
select p || '_q' || n, 'pyq', 'jee-main', p, n, case when k is null then 'Section A' else 'Section B' end, s, c,
       format('JEE Main %s, Shift %s, Question %s. The full question is in the picture.', day, shift, n),
       format('JEE Main %s, शिफ़्ट %s, प्रश्न %s। पूरा प्रश्न चित्र में है।', day, shift, n), 'ai',
       case when k is null then 'other' else 'numerical' end, a, k, 'NTA final answer key (by question ID)', 'official', false, true,
       format('jee/%s/q%s.webp', p, n), case when h = 1 then format('jee/%s/q%s_hi.webp', p, n) end, 'approved', false
  from j
on conflict (id) do update set chapter_id = excluded.chapter_id, answer = excluded.answer, answer_numeric = excluded.answer_numeric,
       diagram_path = excluded.diagram_path, diagram_path_hi = excluded.diagram_path_hi, updated_at = now();

insert into question_options (question_id, label, text_en)
select p || '_q' || n, l, '' from j, unnest(array['A','B','C','D']) l
 where k is null and not (a = 'BONUS' and n % (case when yr = 2024 then 30 else 25 end) not between 1 and 20)
on conflict do nothing;

-- one shared test per paper with at least 60 usable questions, in paper order, at the real pace (2.4 min a question)
insert into tests (id, kind, pattern_id, title, created_for, duration_min, exam)
select md5('jee-paper-test:' || p)::uuid, 'mock', case when min(yr) = 2024 then 'jee-main-2024' else 'jee-main-2026' end,
       format('JEE Main %s · %s, Shift %s · official paper (%s questions)', min(yr), min(day), min(shift), count(*)), null,
       case when min(yr) = 2024 then 180 else round(count(*) * 2.4) end, 'jee-main'
  from j group by p having count(*) >= 60
on conflict (id) do update set title = excluded.title, duration_min = excluded.duration_min;

delete from test_questions where test_id in (select md5('jee-paper-test:' || p)::uuid from j);
insert into test_questions (test_id, question_id, position)
select md5('jee-paper-test:' || p)::uuid, p || '_q' || n, row_number() over (partition by p order by n)
  from j where md5('jee-paper-test:' || p)::uuid in (select id from tests);
