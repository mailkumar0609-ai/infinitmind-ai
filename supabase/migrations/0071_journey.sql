-- 0071: the chapter journey (/journey). A round is an ordinary test of 5 or 10 questions, so its answers feed marking,
-- mistakes, weak chapters and estimates like every other test. These two columns say which step of which chapter it is;
-- stars are worked out from the marked attempts, never stored.
alter table tests add column journey_chapter text references chapters(id);
alter table tests add column journey_level smallint check (journey_level between 1 and 4);
alter table tests add constraint tests_journey_both check ((journey_chapter is null) = (journey_level is null));
create index tests_journey on tests (created_for, journey_chapter) where journey_level is not null;
