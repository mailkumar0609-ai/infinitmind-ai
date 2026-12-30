# IIT-JEE / JEE Advanced official papers (2007-2026)
Papers: `adv/` = https://jeeadv.ac.in/past_qps/<year>_<paper>.pdf (official archive). Answers:
- 2007-2017, 2025, 2026: printed by IIT inside the same files (2007-2009 as filled bubbles).
- 2018-2022, 2024: IIT's own key PDFs. They are no longer on jeeadv.ac.in; the copies came from static.zollege.in,
  media.getmyuni.com and Google Drive links on getmyuni.com. Checked: IIT wording, file dates of the result week, and
  identical copies from two sites where both existed (2019 P1, 2022). 2018's file carries the exam-week date, so it may be the key
  before the last corrections. 2023: no key could be fetched, so its questions are not imported.
Run order: advocr, ocr2, anchors (question positions), bubbles, keys_txt, allkeys (answers), cut (pictures without the answers),
ocrcut, leak (finds answers left in a picture or missing options), advfinal (chapters, pictures, JSON).
`spec.py` = question types and marks per section. 2016-2026 marks are printed in the papers; 2015 and earlier follow
the published schemes and match the known paper totals. 2010 multi-correct partial marks are not modelled.
Left out: matrix-match questions 2007-2015, questions whose passage is missing in IIT's file (2007), one damaged print, two "zero marks to all".
