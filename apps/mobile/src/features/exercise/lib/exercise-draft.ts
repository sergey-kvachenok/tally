import type { COMMAND_KIND, PayloadOf } from '@tally/shared/commands';
import { newSet, openedSets, savedSets, type SettingDefaults } from '@tally/shared/exercise';
import {
  EMPTY_EXERCISE_SETTINGS,
  type Exercise,
  type ExerciseSet,
  exerciseSchema,
  plannedSetShape,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_TYPE,
  type MuscleGroup,
  type PlannedSet,
} from '@tally/shared/model';
import { z } from 'zod';

/** What the form edits: the whole of an exercise with its sets, as the command takes it. */
export type ExerciseDraft = PayloadOf<typeof COMMAND_KIND.CreateExercise>;

/** What a form is opened with; it stays as it is until the form is closed. */
export type OpenedForm = {
  readonly draft: ExerciseDraft;
  /** The sets of a stored exercise in their order; none of a new one. */
  readonly stored: readonly PlannedSet[];
  readonly defaults: SettingDefaults;
  readonly isNew: boolean;
};

type Fresh = {
  readonly name: string;
  readonly muscleGroup: MuscleGroup | null;
  readonly defaults: SettingDefaults;
  readonly newId: () => string;
};

/** «Новое упражнение без настроек» (requirements 2.3) with a name and a group to begin with. */
export const openNew = ({ name, muscleGroup, defaults, newId }: Fresh): OpenedForm => ({
  draft: {
    ...EMPTY_EXERCISE_SETTINGS,
    id: newId(),
    name: name.slice(0, EXERCISE_NAME_MAX_LENGTH),
    type: EXERCISE_TYPE.WeightReps,
    muscleGroup,
    sets: [newSet(newId())],
  },
  stored: [],
  defaults,
  isNew: true,
});

/** Of the stored rows the form has what it edits. */
const editedExercise = exerciseSchema.omit({ userId: true, workoutCount: true });
const editedSet = z.object(plannedSetShape);

export const openStored = (
  row: Exercise,
  setRows: readonly ExerciseSet[],
  defaults: SettingDefaults,
  newId: () => string,
): OpenedForm => {
  const exercise = editedExercise.parse(row);
  const stored = setRows.map((set) => editedSet.parse(set));
  const sets = openedSets(exercise, stored, defaults);
  return {
    // The rows of an exercise may reach the phone before those of its sets: the list is never empty.
    draft: { ...exercise, sets: sets.length === 0 ? [newSet(newId())] : [...sets] },
    stored,
    defaults,
    isNew: false,
  };
};

export const isNamed = ({ name }: Pick<ExerciseDraft, 'name'>): boolean => name.trim() !== '';

/** The payload of a save: the texts without the spaces around them, the untouched weights as they were stored. */
export const savedDraft = (
  { draft: opened, stored, defaults }: OpenedForm,
  draft: ExerciseDraft,
): ExerciseDraft => {
  const note = draft.note?.trim() ?? '';
  return {
    ...draft,
    name: draft.name.trim(),
    note: note === '' ? null : note,
    sets: [...savedSets(opened, stored, defaults, draft.sets)],
  };
};
