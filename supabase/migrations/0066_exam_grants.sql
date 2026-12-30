-- 0066: students choose their exam at signup and can change it in their profile; numerical answers are saved
-- by the student like option letters (RLS on responses already limits rows to their own open attempt).
grant insert (exam) on profiles to authenticated;
grant update (exam) on profiles to authenticated;
grant insert (numeric_answer), update (numeric_answer) on responses to authenticated;
-- Students may see which exam a question belongs to (never its key).
grant select (exam) on questions to authenticated;
