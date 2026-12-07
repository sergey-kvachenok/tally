-- 0052: a row references only rows of its own account. Functions that write state run as
-- security definer and foreign keys ignore RLS, so a plain key let one account point its rows
-- at another account's (take its set number or note slot, block the delete of its exercise).
-- Every reference between two user-owned tables becomes a composite key (ref, user_id) ->
-- parent (id, user_id); each keeps its ON DELETE rule, and SET NULL clears only the reference.
-- tests/same-account-references.test.ts finds every such key in pg_constraint and fails on a
-- plain one, so a later table cannot bring the hole back. Shared reference data (catalog,
-- features, plans, promo codes) and the owner key to profiles stay plain keys. One deliberate
-- exception: entitlements.admin_action_id -> admin_actions(id), keyed by target_user_id rather
-- than user_id and written only by admins; it becomes composite when the admin grant function
-- lands. The id columns with no key at all are pinned by the same test.

-- The parent side: (id, user_id) is unique wherever a child references the table.
alter table public.devices add constraint devices_id_user_id_key unique (id, user_id);
alter table public.user_exercises add constraint user_exercises_id_user_id_key unique (id, user_id);
alter table public.templates add constraint templates_id_user_id_key unique (id, user_id);
alter table public.template_versions add constraint template_versions_id_user_id_key unique (id, user_id);
alter table public.template_superset_groups
  add constraint template_superset_groups_id_user_id_key unique (id, user_id);
alter table public.programs add constraint programs_id_user_id_key unique (id, user_id);
alter table public.program_positions add constraint program_positions_id_user_id_key unique (id, user_id);
alter table public.program_periods add constraint program_periods_id_user_id_key unique (id, user_id);
alter table public.program_rounds add constraint program_rounds_id_user_id_key unique (id, user_id);
alter table public.program_round_items
  add constraint program_round_items_id_user_id_key unique (id, user_id);
alter table public.workouts add constraint workouts_id_user_id_key unique (id, user_id);
alter table public.workout_superset_groups
  add constraint workout_superset_groups_id_user_id_key unique (id, user_id);
alter table public.workout_exercises add constraint workout_exercises_id_user_id_key unique (id, user_id);
alter table public.entitlements add constraint entitlements_id_user_id_key unique (id, user_id);
alter table public.promo_redemptions add constraint promo_redemptions_id_user_id_key unique (id, user_id);
alter table public.command_log add constraint command_log_command_id_user_id_key unique (command_id, user_id);

-- Library.
alter table public.user_exercises drop constraint user_exercises_merged_into_fkey,
  add constraint user_exercises_merged_into_fkey foreign key (merged_into, user_id)
    references public.user_exercises (id, user_id);
alter table public.user_exercise_muscles drop constraint user_exercise_muscles_exercise_id_fkey,
  add constraint user_exercise_muscles_exercise_id_fkey foreign key (exercise_id, user_id)
    references public.user_exercises (id, user_id) on delete cascade;
alter table public.exercise_merges drop constraint exercise_merges_from_exercise_id_fkey,
  add constraint exercise_merges_from_exercise_id_fkey foreign key (from_exercise_id, user_id)
    references public.user_exercises (id, user_id) on delete cascade;
alter table public.exercise_merges drop constraint exercise_merges_into_exercise_id_fkey,
  add constraint exercise_merges_into_exercise_id_fkey foreign key (into_exercise_id, user_id)
    references public.user_exercises (id, user_id) on delete cascade;

-- Templates.
alter table public.templates drop constraint templates_current_version_fk,
  add constraint templates_current_version_fk foreign key (current_version_id, user_id)
    references public.template_versions (id, user_id) deferrable initially deferred;
alter table public.template_versions drop constraint template_versions_template_id_fkey,
  add constraint template_versions_template_id_fkey foreign key (template_id, user_id)
    references public.templates (id, user_id) on delete cascade;
alter table public.template_superset_groups drop constraint template_superset_groups_version_id_fkey,
  add constraint template_superset_groups_version_id_fkey foreign key (version_id, user_id)
    references public.template_versions (id, user_id) on delete cascade;
alter table public.template_exercises drop constraint template_exercises_version_id_fkey,
  add constraint template_exercises_version_id_fkey foreign key (version_id, user_id)
    references public.template_versions (id, user_id) on delete cascade;
alter table public.template_exercises drop constraint template_exercises_exercise_id_fkey,
  add constraint template_exercises_exercise_id_fkey foreign key (exercise_id, user_id)
    references public.user_exercises (id, user_id);
alter table public.template_exercises drop constraint template_exercises_superset_group_id_fkey,
  add constraint template_exercises_superset_group_id_fkey foreign key (superset_group_id, user_id)
    references public.template_superset_groups (id, user_id) on delete set null (superset_group_id);

-- Programs.
alter table public.program_positions drop constraint program_positions_program_id_fkey,
  add constraint program_positions_program_id_fkey foreign key (program_id, user_id)
    references public.programs (id, user_id) on delete cascade;
alter table public.program_positions drop constraint program_positions_template_id_fkey,
  add constraint program_positions_template_id_fkey foreign key (template_id, user_id)
    references public.templates (id, user_id);
alter table public.program_periods drop constraint program_periods_program_id_fkey,
  add constraint program_periods_program_id_fkey foreign key (program_id, user_id)
    references public.programs (id, user_id) on delete cascade;
alter table public.program_rounds drop constraint program_rounds_period_id_fkey,
  add constraint program_rounds_period_id_fkey foreign key (period_id, user_id)
    references public.program_periods (id, user_id) on delete cascade;
alter table public.program_round_items drop constraint program_round_items_round_id_fkey,
  add constraint program_round_items_round_id_fkey foreign key (round_id, user_id)
    references public.program_rounds (id, user_id) on delete cascade;
alter table public.program_round_items drop constraint program_round_items_position_id_fkey,
  add constraint program_round_items_position_id_fkey foreign key (position_id, user_id)
    references public.program_positions (id, user_id);
alter table public.program_round_items drop constraint program_round_items_workout_id_fkey,
  add constraint program_round_items_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete set null (workout_id);

-- Workouts.
alter table public.workouts drop constraint workouts_active_device_id_fkey,
  add constraint workouts_active_device_id_fkey foreign key (active_device_id, user_id)
    references public.devices (id, user_id) on delete set null (active_device_id);
alter table public.workouts drop constraint workouts_template_id_fkey,
  add constraint workouts_template_id_fkey foreign key (template_id, user_id)
    references public.templates (id, user_id);
alter table public.workouts drop constraint workouts_template_version_id_fkey,
  add constraint workouts_template_version_id_fkey foreign key (template_version_id, user_id)
    references public.template_versions (id, user_id);
alter table public.workouts drop constraint workouts_program_round_item_id_fkey,
  add constraint workouts_program_round_item_id_fkey foreign key (program_round_item_id, user_id)
    references public.program_round_items (id, user_id) on delete set null (program_round_item_id);
alter table public.workout_superset_groups drop constraint workout_superset_groups_workout_id_fkey,
  add constraint workout_superset_groups_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade;
alter table public.workout_pauses drop constraint workout_pauses_workout_id_fkey,
  add constraint workout_pauses_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade;
alter table public.workout_exercises drop constraint workout_exercises_workout_id_fkey,
  add constraint workout_exercises_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade;
alter table public.workout_exercises drop constraint workout_exercises_exercise_id_fkey,
  add constraint workout_exercises_exercise_id_fkey foreign key (exercise_id, user_id)
    references public.user_exercises (id, user_id);
alter table public.workout_exercises drop constraint workout_exercises_replaced_from_exercise_id_fkey,
  add constraint workout_exercises_replaced_from_exercise_id_fkey
    foreign key (replaced_from_exercise_id, user_id) references public.user_exercises (id, user_id);
alter table public.workout_exercises drop constraint workout_exercises_superset_group_id_fkey,
  add constraint workout_exercises_superset_group_id_fkey foreign key (superset_group_id, user_id)
    references public.workout_superset_groups (id, user_id) on delete set null (superset_group_id);
alter table public.sets drop constraint sets_workout_exercise_id_fkey,
  add constraint sets_workout_exercise_id_fkey foreign key (workout_exercise_id, user_id)
    references public.workout_exercises (id, user_id) on delete cascade;
alter table public.notes drop constraint notes_workout_id_fkey,
  add constraint notes_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade;
alter table public.notes drop constraint notes_workout_exercise_id_fkey,
  add constraint notes_workout_exercise_id_fkey foreign key (workout_exercise_id, user_id)
    references public.workout_exercises (id, user_id) on delete cascade;

-- Voice and entitlements.
alter table public.voice_turns drop constraint voice_turns_workout_id_fkey,
  add constraint voice_turns_workout_id_fkey foreign key (workout_id, user_id)
    references public.workouts (id, user_id) on delete cascade;
alter table public.voice_turns drop constraint voice_turns_proposed_command_id_fkey,
  add constraint voice_turns_proposed_command_id_fkey foreign key (proposed_command_id, user_id)
    references public.command_log (command_id, user_id);
alter table public.voice_turns drop constraint voice_turns_final_command_id_fkey,
  add constraint voice_turns_final_command_id_fkey foreign key (final_command_id, user_id)
    references public.command_log (command_id, user_id);
alter table public.promo_redemptions drop constraint promo_redemptions_entitlement_id_fkey,
  add constraint promo_redemptions_entitlement_id_fkey foreign key (entitlement_id, user_id)
    references public.entitlements (id, user_id);
alter table public.entitlements drop constraint entitlements_promo_redemption_id_fkey,
  add constraint entitlements_promo_redemption_id_fkey foreign key (promo_redemption_id, user_id)
    references public.promo_redemptions (id, user_id) deferrable initially deferred;
