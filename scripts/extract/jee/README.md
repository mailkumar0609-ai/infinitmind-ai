# JEE Main official papers
Run in one work folder, in this order: `dl.py` (NTA downloads), `keys.py` (NTA final keys -> keys.json), `papers.py`
(cuts question pictures, joins answers by NTA question ID), `ocr.py` (text used only for chapter sorting), `cls.py`
(Physics/Chemistry chapters, trained on the tagged NEET bank), `mrules.py` (Maths chapter rules), `final.py` (hand-read
chapter corrections, pictures to `public/jee/`, `jee_main_questions.json`). Load with `supabase/data/jee_main_papers.sql`.
The corrections in `final.py` are positions in that exact run: with new papers, add a new list instead of re-running it.
