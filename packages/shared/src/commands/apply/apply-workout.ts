import { exerciseAsEdited } from '../../exercise/catalog-edits';
import { setsAsRecorded } from '../../exercise/exercise-form';
import type { SettingDefaults } from '../../exercise/exercise-settings';
import { hasWeight } from '../../exercise/exercise-type';
import { isGroupArchived } from '../../exercise/groups';
import { isWithinBounds } from '../../exercise/recorded-form';
import { mayStepBy } from '../../exercise/step-change';
import type { ExerciseFields, SetValues } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import { type CardExercise, WORKOUT_STATE, type WorkoutSet } from '../../model/workout';
import { setNumbersOf } from '../../workout/card-sets';
import { cardSettingsOf, entersWorkout } from '../../workout/entry';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { newCard } from './card-changes';
import { openCatalogExerciseOf } from './catalog-exercise-of';
import { knownGroups } from './known-groups';
import { placeAtEnd } from './place-changes';
import type { ReadModel } from './read-model';
import { applied, insertRow, refuse, upsertRow } from './row-change-builders';
import { type Found, runningWorkoutOf } from './running-workout-of';

// The running workout and its cards (requirements 5.1, 5.5); its sets: apply-workout-sets.ts. Which of the
// gestures have an inverse: decisions/commands.md, "A workout is written by its gestures".

/** «Пустая тренировка». One workout runs at a time; the table's unique index says the same. */
export const applyStartWorkout: Applier<typeof COMMAND_KIND.StartWorkout> = (model, command) => {
  if (model.getWorkout(command.payload.id) !== null) return refuse(REFUSAL_REASON.WorkoutExists);
  if (model.getRunningWorkout() !== null) return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  const workout = { ...command.payload, state: WORKOUT_STATE.Running, finishedAt: null };
  return applied([insertRow(TABLE_NAME.Workouts, workout)]);
};

/** The exercise as the library has it now; refused when it is not there or is in the archive. */
const libraryExerciseOf = (
  model: ReadModel,
  { exerciseSlug, exerciseId }: CardExercise,
): Found<{ readonly exercise: ExerciseFields }> => {
  if (exerciseSlug !== null) {
    const found = openCatalogExerciseOf(model, exerciseSlug);
    return found.ok
      ? { ok: true, exercise: exerciseAsEdited(found.catalog, found.edits ?? undefined) }
      : found;
  }
  const exercise = exerciseId === null ? null : model.getExercise(exerciseId);
  if (exercise === null) return refuse(REFUSAL_REASON.ExerciseNotFound);
  return isGroupArchived(knownGroups(model), exercise)
    ? refuse(REFUSAL_REASON.GroupArchived)
    : { ok: true, exercise };
};

/** The sets of a new card: the start values read in its units, none of them done. */
const cardSetsOf = (
  exercise: ExerciseFields,
  sets: readonly (SetValues & { readonly id: string })[],
  defaults: SettingDefaults,
): readonly Omit<WorkoutSet, 'workoutExerciseId'>[] =>
  setsAsRecorded(exercise, sets, defaults).map((set, position) => ({
    id: set.id,
    position,
    ...setNumbersOf(set),
    doneAt: null,
  }));

/** «+ Упражнение»: the exercise as the last card (requirements 5.5). */
export const applyAddWorkoutExercise: Applier<typeof COMMAND_KIND.AddWorkoutExercise> = (
  model,
  command,
) => {
  const { sets, ...card } = command.payload;
  const running = runningWorkoutOf(model, card.workoutId);
  if (!running.ok) return running;
  const cards = model.getWorkoutExercises(card.workoutId);
  if (cards.some(({ id }) => id === card.id)) return refuse(REFUSAL_REASON.WorkoutCardExists);
  const defaults = model.getSettings();
  if (defaults === null) return refuse(REFUSAL_REASON.SettingsNotFound);
  const found = libraryExerciseOf(model, card);
  if (!found.ok) return found;
  const { exercise } = found;
  if (!entersWorkout(exercise)) return refuse(REFUSAL_REASON.ExerciseTimed);
  // A number of a field the exercise does not record is left out; one out of its bounds is never lost.
  if (!sets.every((set) => isWithinBounds(exercise, set))) {
    return refuse(REFUSAL_REASON.ValueNotRecorded);
  }
  const row = {
    ...card,
    ...cardSettingsOf(exercise, defaults),
    position: placeAtEnd(cards),
  };
  return applied(newCard(row, cardSetsOf(exercise, sets, defaults)));
};

/** «Шаг веса» in a workout (requirements 5.2): of this card only, never of the library. */
export const applyChangeWorkoutWeightStep: Applier<typeof COMMAND_KIND.ChangeWorkoutWeightStep> = (
  model,
  command,
) => {
  const { id, change } = command.payload;
  const card = model.getWorkoutExercise(id);
  if (card === null) return refuse(REFUSAL_REASON.WorkoutCardNotFound);
  const running = runningWorkoutOf(model, card.workoutId);
  if (!running.ok) return running;
  if (!hasWeight(card) || !mayStepBy(change, card.weightUnit)) {
    return refuse(REFUSAL_REASON.ValueNotRecorded);
  }
  return applied([upsertRow(TABLE_NAME.WorkoutExercises, { ...card, ...change })]);
};
