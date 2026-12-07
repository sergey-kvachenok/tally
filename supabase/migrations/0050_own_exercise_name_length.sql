-- 0050: an own exercise's name is at most 60 characters (decision of the author, 7 Dec 2026:
-- a card fits it in three lines at the smallest readable size). Expand → contract: the check
-- is NOT VALID, so rows written before (up to 80) stay readable; every new write is checked,
-- and UpsertExercise answers invalid_payload (check_violation) like the phone's schema.

alter table public.user_exercises
  add constraint user_exercises_own_name_length
    check (name is null or char_length(name) <= 60) not valid;
