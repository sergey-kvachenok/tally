import { exerciseAsEdited } from '../../exercise/catalog-edits';
import { setsAsRecorded } from '../../exercise/exercise-form';
import type { SettingDefaults } from '../../exercise/exercise-settings';
import { isGroupArchived } from '../../exercise/groups';
import { isWithinBounds } from '../../exercise/recorded-form';
import type { ExerciseFields, SetValues } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  type CardExercise,
  isRunning,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '../../model/workout';
import { canBeDone, isDone, mayHold, setNumbersOf, setsOnDone } from '../../workout/card-sets';
import { cardSettingsOf, entersWorkout } from '../../workout/entry';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { newCard } from './card-changes';
import { openCatalogExerciseOf } from './catalog-exercise-of';
import { knownGroups } from './known-groups';
import type { ReadModel } from './read-model';
import { applied, insertRow, refuse, upsertRow } from './row-change-builders';

// The running workout (requirements 5.1, 5.2). None of these gestures has an «Отменить», so none has an
// inverse (decisions/commands.md, "A workout is written by its gestures").

/** «Пустая тренировка». One workout runs at a time; the table's unique index says the same. */
export const applyStartWorkout: Applier<typeof COMMAND_KIND.StartWorkout> = (model, command) => {
  if (model.getWorkout(command.payload.id) !== null) return refuse(REFUSAL_REASON.WorkoutExists);
  if (model.getRunningWorkout() !== null) return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  const workout = { ...command.payload, finishedAt: null };
  return applied([insertRow(TABLE_NAME.Workouts, workout)]);
};

type Found<T> = ({ readonly ok: true } & T) | ApplyRefusal;

const runningWorkoutOf = (model: ReadModel, id: string): Found<{ readonly workout: Workout }> => {
  const workout = model.getWorkout(id);
  if (workout === null) return refuse(REFUSAL_REASON.WorkoutNotFound);
  return isRunning(workout) ? { ok: true, workout } : refuse(REFUSAL_REASON.WorkoutFinished);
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
    position: (cards.at(-1)?.position ?? -1) + 1,
  };
  return applied(newCard(row, cardSetsOf(exercise, sets, defaults)));
};

type OpenSet = { readonly set: WorkoutSet; readonly card: WorkoutExercise };

/** A set of the running workout that is still to be done. */
const openSetOf = (model: ReadModel, id: string): Found<OpenSet> => {
  const set = model.getWorkoutSet(id);
  const card = set === null ? null : model.getWorkoutExercise(set.workoutExerciseId);
  if (set === null || card === null) return refuse(REFUSAL_REASON.WorkoutSetNotFound);
  const running = runningWorkoutOf(model, card.workoutId);
  if (!running.ok) return running;
  return isDone(set) ? refuse(REFUSAL_REASON.WorkoutSetDone) : { ok: true, set, card };
};

/** The numbers of one set, and of no other. */
export const applyEditWorkoutSet: Applier<typeof COMMAND_KIND.EditWorkoutSet> = (
  model,
  command,
) => {
  const { id, ...numbers } = command.payload;
  const found = openSetOf(model, id);
  if (!found.ok) return found;
  const { card, set } = found;
  if (!mayHold(card, { ...set, ...numbers })) return refuse(REFUSAL_REASON.ValueNotRecorded);
  return applied([upsertRow(TABLE_NAME.WorkoutSets, { ...set, ...numbers })]);
};

/** «Готово»: the set is done with the numbers it has; the later ones get those they have none of (setsOnDone). */
export const applyCompleteWorkoutSet: Applier<typeof COMMAND_KIND.CompleteWorkoutSet> = (
  model,
  command,
) => {
  const { id, doneAt } = command.payload;
  const found = openSetOf(model, id);
  if (!found.ok) return found;
  const { card, set } = found;
  if (!canBeDone(card, set)) return refuse(REFUSAL_REASON.WorkoutSetIncomplete);
  return applied(
    setsOnDone(card, model.getWorkoutSets([card.id]), set, doneAt).map((row) =>
      upsertRow(TABLE_NAME.WorkoutSets, row),
    ),
  );
};
