-- 0048: the welcome walkthrough (/welcome) is shown once; this records when the student first saw it.
alter table profiles add column if not exists welcome_seen_at timestamptz;
