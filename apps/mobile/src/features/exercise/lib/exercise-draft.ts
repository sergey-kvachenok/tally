import type { COMMAND_KIND, PayloadOf } from '@tally/shared/commands';
import {
  newExerciseSets,
  openedSets,
  recordedForm,
  savedSets,
  type SettingDefaults,
} from '@tally/shared/exercise';
import {
  editedExerciseSchema,
  EMPTY_EXERCISE_SETTINGS,
  type Exercise,
  type ExerciseSet,
  plannedSetShape,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_TYPE,
  type MuscleGroup,
  type PlannedSet,
  startOfText,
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
    name: startOfText(name, EXERCISE_NAME_MAX_LENGTH),
    type: EXERCISE_TYPE.WeightReps,
    muscleGroup,
    sets: [...newExerciseSets(newId)],
  },
  stored: [],
  defaults,
  isNew: true,
});

/** Of a stored set the form has what it edits. */
const editedSet = z.object(plannedSetShape);

/** Its `setRows` are all the exercise has, and never none: a save deletes the ones the form has not. */
export const openStored = (
  row: Exercise,
  setRows: readonly ExerciseSet[],
  defaults: SettingDefaults,
): OpenedForm => {
  const exercise = editedExerciseSchema.parse(row);
  const stored = setRows.map((set) => editedSet.parse(set));
  return {
    draft: { ...exercise, sets: [...openedSets(exercise, stored, defaults)] },
    stored,
    defaults,
    isNew: false,
  };
};

export const isNamed = ({ name }: Pick<ExerciseDraft, 'name'>): boolean => name.trim() !== '';

/**
 * The payload of a save: only the fields the exercise records, the texts without the spaces around them, the
 * untouched numbers as they were stored.
 */
export const savedDraft = (
  { draft: opened, stored, defaults }: OpenedForm,
  draft: ExerciseDraft,
): ExerciseDraft => {
  const note = draft.note?.trim() ?? '';
  return recordedForm({
    ...draft,
    name: draft.name.trim(),
    note: note === '' ? null : note,
    sets: [...savedSets(opened, stored, defaults, draft)],
  });
};
