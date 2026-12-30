-- 0064: JEE Main foundation (founder decision 2026-12-30: add IIT-JEE, JEE Main first, official papers only,
-- student picks the exam at signup).
-- 1. Mathematics as a subject, with the rationalised NCERT Class 11/12 chapters.
-- 2. profiles.exam: the exam a student prepares for ('neet' default, 'jee-main').
-- 3. questions.exam: which exam a question belongs to; students only practise their own exam's questions.
-- 4. Numerical-value questions (JEE Main Section B): questions.answer_numeric holds the official key as
--    accepted values separated by '|' ('5' or '5|6') or a range 'low..high'. A numerical question has no options
--    and no letter answer; BONUS stays in questions.answer. responses.numeric_answer holds what the student typed.
-- 5. target_score allows JEE scores (out of 300); the app checks the range per exam.

alter table subjects drop constraint subjects_id_check;
alter table subjects add constraint subjects_id_check
  check (id in ('physics', 'chemistry', 'botany', 'zoology', 'mathematics'));
insert into subjects (id, name_en, name_hi) values ('mathematics', 'Mathematics', 'गणित')
  on conflict (id) do nothing;

-- in_current_syllabus for Mathematics follows the JEE Main 2026 syllabus (Linear Inequalities and Linear
-- Programming are not in it).
insert into chapters (id, subject_id, ncert_class, ncert_chapter_no, name_en, name_hi, in_current_syllabus) values
  ('mat11-ch01', 'mathematics', 11, 1, 'Sets', 'समुच्चय', true),
  ('mat11-ch02', 'mathematics', 11, 2, 'Relations and Functions', 'संबंध एवं फलन', true),
  ('mat11-ch03', 'mathematics', 11, 3, 'Trigonometric Functions', 'त्रिकोणमितीय फलन', true),
  ('mat11-ch04', 'mathematics', 11, 4, 'Complex Numbers and Quadratic Equations', 'सम्मिश्र संख्याएँ और द्विघातीय समीकरण', true),
  ('mat11-ch05', 'mathematics', 11, 5, 'Linear Inequalities', 'रैखिक असमिकाएँ', false),
  ('mat11-ch06', 'mathematics', 11, 6, 'Permutations and Combinations', 'क्रमचय और संचय', true),
  ('mat11-ch07', 'mathematics', 11, 7, 'Binomial Theorem', 'द्विपद प्रमेय', true),
  ('mat11-ch08', 'mathematics', 11, 8, 'Sequences and Series', 'अनुक्रम तथा श्रेणी', true),
  ('mat11-ch09', 'mathematics', 11, 9, 'Straight Lines', 'सरल रेखाएँ', true),
  ('mat11-ch10', 'mathematics', 11, 10, 'Conic Sections', 'शंकु परिच्छेद', true),
  ('mat11-ch11', 'mathematics', 11, 11, 'Introduction to Three Dimensional Geometry', 'त्रिविमीय ज्यामिति का परिचय', true),
  ('mat11-ch12', 'mathematics', 11, 12, 'Limits and Derivatives', 'सीमा और अवकलज', true),
  ('mat11-ch13', 'mathematics', 11, 13, 'Statistics', 'सांख्यिकी', true),
  ('mat11-ch14', 'mathematics', 11, 14, 'Probability', 'प्रायिकता', true),
  ('mat12-ch01', 'mathematics', 12, 1, 'Relations and Functions', 'संबंध एवं फलन', true),
  ('mat12-ch02', 'mathematics', 12, 2, 'Inverse Trigonometric Functions', 'प्रतिलोम त्रिकोणमितीय फलन', true),
  ('mat12-ch03', 'mathematics', 12, 3, 'Matrices', 'आव्यूह', true),
  ('mat12-ch04', 'mathematics', 12, 4, 'Determinants', 'सारणिक', true),
  ('mat12-ch05', 'mathematics', 12, 5, 'Continuity and Differentiability', 'सांतत्य तथा अवकलनीयता', true),
  ('mat12-ch06', 'mathematics', 12, 6, 'Application of Derivatives', 'अवकलज के अनुप्रयोग', true),
  ('mat12-ch07', 'mathematics', 12, 7, 'Integrals', 'समाकलन', true),
  ('mat12-ch08', 'mathematics', 12, 8, 'Application of Integrals', 'समाकलनों के अनुप्रयोग', true),
  ('mat12-ch09', 'mathematics', 12, 9, 'Differential Equations', 'अवकल समीकरण', true),
  ('mat12-ch10', 'mathematics', 12, 10, 'Vector Algebra', 'सदिश बीजगणित', true),
  ('mat12-ch11', 'mathematics', 12, 11, 'Three Dimensional Geometry', 'त्रिविमीय ज्यामिति', true),
  ('mat12-ch12', 'mathematics', 12, 12, 'Linear Programming', 'रैखिक प्रोग्रामन', false),
  ('mat12-ch13', 'mathematics', 12, 13, 'Probability', 'प्रायिकता', true)
on conflict (id) do nothing;

alter table profiles add column exam text not null default 'neet' check (exam in ('neet', 'jee-main'));
alter table profiles drop constraint profiles_target_score_check;
alter table profiles add constraint profiles_target_score_check check (target_score between 1 and 720);

alter table questions add column exam text not null default 'neet' check (exam in ('neet', 'jee-main'));
create index on questions (exam, subject_id, status);
alter table questions add column answer_numeric text check (
  answer_numeric ~ '^-?[0-9]+(\.[0-9]+)?(\|-?[0-9]+(\.[0-9]+)?)*$'
  or answer_numeric ~ '^-?[0-9]+(\.[0-9]+)?\.\.-?[0-9]+(\.[0-9]+)?$');
alter table questions add constraint questions_one_key_kind_check
  check (answer_numeric is null or answer is null or answer = 'BONUS');
-- Mathematics is JEE-only.
alter table questions add constraint questions_maths_is_jee_check
  check (subject_id <> 'mathematics' or exam = 'jee-main');

alter table responses add column numeric_answer text check (char_length(numeric_answer) <= 20);
alter table responses add constraint responses_one_answer_kind_check
  check (chosen is null or numeric_answer is null);
