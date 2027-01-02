-- 0074: a subject teacher found no mistake in this explanation (see teacher_reviews, 0073). A changed text loses the mark.
alter table question_explanations add column teacher_ok boolean not null default false;
create function explanation_text_changed() returns trigger language plpgsql set search_path = public as $$
begin
  if new.body is distinct from old.body then new.teacher_ok := false; end if;
  return new;
end $$;
revoke execute on function explanation_text_changed() from public, anon, authenticated;
create trigger explanation_text_changed before update of body on question_explanations for each row execute function explanation_text_changed();
