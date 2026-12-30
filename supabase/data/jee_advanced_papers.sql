-- Loads data/processed/jee_advanced_questions.json (after 0068). Step 1:
--   select net.http_get('https://raw.githubusercontent.com/mailkumar0609-ai/infinitmind-ai/<commit>/data/processed/jee_advanced_questions.json', timeout_milliseconds := 30000);
-- Step 2: replace :request_id and run the rest in one transaction.
begin;
create temp table j on commit drop as
select x->>'p' p, (x->>'n')::int n, (x->>'q')::int q, x->>'s' s, x->>'c' c, x->>'y' y, x->>'a' a, x->>'m' m, x->>'k' k,
       (x->>'mc')::int mc, (x->>'mw')::int mw, (x->>'mp')::int = 1 mp, (x->>'d')::int d,
       substr(x->>'p', 1, 4)::int yr, right(x->>'p', 1) pn, case when substr(x->>'p', 1, 4)::int < 2013 then 'IIT-JEE' else 'JEE Advanced' end ex
  from net._http_response r, jsonb_array_elements(r.content::jsonb) x where r.id = :request_id and r.status_code = 200;
insert into papers (id, year, exam, paper, set_code, languages, source_file, notes)
select p, min(yr), min(ex), 'Paper ' || min(pn), null, array['en'], 'jeeadv.ac.in/past_qps ' || min(yr) || '_' || min(pn),
       'Official paper; answers printed by IIT (2018-2024: IIT key document)'
  from j group by p on conflict (id) do nothing;
insert into questions (id, source, exam, paper_id, q_no, section, subject_id, chapter_id, stem_en, stem_hi, stem_hi_source, style, answer, answer_numeric,
                       multi_correct, answer_multi, marks_correct, marks_wrong, marks_partial, answer_source, key_status, has_diagram, picture_only, diagram_path, status, needs_review)
select p || '_q' || n, 'pyq', 'jee-advanced', p, n, null, s, c,
       format('%s %s, Paper %s, Question %s. The full question is in the picture.', ex, yr, pn, q),
       format('%s %s, पेपर %s, प्रश्न %s। पूरा प्रश्न चित्र में है।', ex, yr, pn, q), 'ai',
       case when y = 'N' then 'numerical' else 'other' end, a, k, y = 'M', m, mc, mw, mp, 'IIT official answer', 'official', false, true,
       format('jee/%s/q%s.webp', p, n), 'approved', false
  from j on conflict (id) do nothing;
insert into question_options (question_id, label, text_en)
select p || '_q' || n, l, '' from j, unnest(array['A','B','C','D']) l where y <> 'N' on conflict do nothing;
insert into tests (id, kind, pattern_id, title, created_for, duration_min, exam)
select md5('jee-adv-test:' || p)::uuid, 'mock', 'jee-advanced', format('%s %s · Paper %s · official paper (%s questions)', min(ex), min(yr), min(pn), count(*)), null, min(d), 'jee-advanced'
  from j group by p on conflict (id) do update set title = excluded.title, duration_min = excluded.duration_min;
insert into test_questions (test_id, question_id, position)
select md5('jee-adv-test:' || p)::uuid, p || '_q' || n, row_number() over (partition by p order by n) from j on conflict do nothing;
commit;
