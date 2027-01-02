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
| College lists incomplete | JEE: CSAB, Delhi, MP, UP, Chandigarh, Odisha, Bihar, Jharkhand, and Maharashtra's all-India seats. NEET state seats: Bihar, MP, Haryana, Jharkhand | Other states publish no readable official list, or none from here (West Bengal, Rajasthan, Haryana B.Tech, Telangana, UP NEET ...); Maharashtra's own state seats use MHT-CET |
| Past questions still held back (24 NEET) | Dropped questions, several answers with no official key for that year, or a source page with a missing part | NTA's old keys (2016 to 2020, 2023), if they turn up |
| JEE Main papers start in 2024 | NTA's site has no full older papers; copies are on coaching sites, which rule 6 forbids | The founder's own official PDFs, if he has them |
| Rank among few students | Official all-India range until 100 students took the mock | Students |
