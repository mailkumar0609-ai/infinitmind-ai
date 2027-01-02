# Honest limits (started 2 January 2027)

What the app cannot claim yet, what was done about it, and what only people can finish.

| Limit | Now | What finishes it |
|---|---|---|
| No teacher has checked the content | Private review link for a teacher (`/admin/teachers` makes it), mistakes take an explanation off at once, "checked by a subject teacher" shows only after a real check. An AI reads the JEE notes and lists possible mistakes (`agent_events`, `note-audit`) | One teacher per subject |
| Few explanations | Written day and night on free AI in two steps (`freeSolutionsServer.ts`) | Time; $10 of OpenRouter credit makes it much faster |
| Hindi incomplete | Explanations, JEE notes and questions are translated on free AI with code checks | Time; a Hindi-medium teacher to read samples |
| JEE questions are pictures | Three sizes kept on the phone, search by words (`/search`) | Nothing: the official picture stays the original (rule 1) |
| No difficulty | AI estimate for every official question, used by Journey and search, always called an estimate | Real answers (`question_stats`) |
| Few hands-on topics | 27 (`src/lib/labs`) | Recorded video lessons need a person |
| Predicted scores never compared with real ones | Range widened after a test on made-up students; students can add their result; public record `/prediction-record` | Real results, from 10 per exam |
| High-probability chapters are only a guide | The page shows how much of later papers the list really covered | Nothing: exams stay open |
| College lists incomplete | JEE: CSAB, Delhi, MP, UP, Chandigarh, Odisha, Bihar. NEET state seats: Bihar, MP | More official lists each year (WBJEE, Haryana, Jharkhand, Rajasthan, Maharashtra ... could not be read from here) |
| Rank among few students | Official all-India range until 100 students took the mock | Students |
