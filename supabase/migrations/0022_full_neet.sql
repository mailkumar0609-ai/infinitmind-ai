-- 0022: full NEET — Physics, Chemistry, Botany, Zoology (founder decision 2026-10-24; the app was Biology-only).
--
-- Forecast models per subject group. Biology (Botany + Zoology, one 90-question half of the paper) keeps the kinds
-- 'concept', 'section' and 'line'; Physics and Chemistry (45 questions each) get their own kinds, so each subject's
-- model is promoted on its own backtest (scripts/pipeline/run_pipeline.py) and the app reads all of them
-- (src/lib/models.ts). Their rows sit in the same forecast tables under their own model_version ('…-physics',
-- '…-chemistry'), so the unique (model_version, target_year, study_rank) of section_forecasts still holds.
alter table active_models drop constraint if exists active_models_kind_check;
alter table active_models add constraint active_models_kind_check check (kind in (
  'concept', 'section', 'line',
  'concept_physics', 'section_physics', 'line_physics',
  'concept_chemistry', 'section_chemistry', 'line_chemistry'
));

comment on column section_forecasts.expected_questions is
  'expected questions in this subject group''s part of one NEET paper (Biology 90, Physics 45, Chemistry 45)';
comment on column line_forecasts.read_pct is
  'share of this subject group''s NCERT words read once this line is done (0-100)';
