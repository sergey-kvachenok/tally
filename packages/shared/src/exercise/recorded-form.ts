import { cardioFlagsOf } from '../model/cardio-fields';
import type { ExerciseSettings, PlannedSet } from '../model/exercise';
import type { ExerciseType, MuscleGroup } from '../model/exercise-constants';
import { NO_EQUIPMENT, NO_WEIGHT_STEP } from './exercise-settings';
import {
  hasDistance,
  hasEquipment,
  hasMuscleGroup,
  hasTime,
  hasWeight,
  isCardio,
  mayRecord,
  type Recording,
  type SetField,
  setFieldsOf,
} from './exercise-type';
import { distanceIn, weightIn } from './set-editor';

// A saved exercise holds only what its type and its chosen fields record (requirements 2.1, 2.3). The
// open form may hold more, so that a choice taken back finds the values that were there.

type Fields = ExerciseSettings & {
  readonly type: ExerciseType;
  readonly muscleGroup: MuscleGroup | null;
};

type Part = {
  readonly isOf: (exercise: Recording) => boolean;
  /** Its fields, as an exercise without the part holds them. */
  readonly without: Partial<Fields>;
};

/** The fields that only some exercises have. */
const PARTS: readonly Part[] = [
  { isOf: hasMuscleGroup, without: { muscleGroup: null } },
  { isOf: isCardio, without: cardioFlagsOf([]) },
  { isOf: hasEquipment, without: { ...NO_EQUIPMENT, ownEquipment: null } },
  { isOf: hasWeight, without: { ...NO_WEIGHT_STEP, weightUnit: null } },
  { isOf: hasDistance, without: { distanceUnit: null } },
  { isOf: hasTime, without: { timerMode: null } },
];

const absentFrom = (exercise: Recording): Partial<Fields> =>
  PARTS.reduce<Partial<Fields>>(
    (absent, { isOf, without }) => (isOf(exercise) ? absent : { ...absent, ...without }),
    {},
  );

/** The fields that hold something the exercise does not have. */
export const foreignFields = (exercise: Fields): readonly (keyof Fields)[] =>
  (Object.entries(absentFrom(exercise)) as [keyof Fields, unknown][]).flatMap(([field, none]) =>
    exercise[field] === none ? [] : [field],
  );

/** The sets with only the numbers that are to stay. */
const setsWithOnly = (
  sets: readonly PlannedSet[],
  stays: (set: PlannedSet, field: SetField) => boolean,
): readonly PlannedSet[] =>
  sets.map((set) => {
    const left = (field: SetField) => (stays(set, field) ? set[field] : null);
    return {
      id: set.id,
      ...weightIn(left('weight'), set.weightUnit),
      ...distanceIn(left('distance'), set.distanceUnit),
      reps: left('reps'),
      timeSec: left('timeSec'),
      isCustomized: set.isCustomized,
    };
  });

/** The stored sets with only what the exercise may hold: a form with anything else is refused. */
export const allowedSets = (
  exercise: Recording,
  sets: readonly PlannedSet[],
): readonly PlannedSet[] => setsWithOnly(sets, (set, field) => mayRecord(exercise, set, field));

/**
 * The form's sets with only the fields the exercise records. A number of such a field stays whatever it
 * is: one out of its bounds is for the command to refuse, not for a save to lose.
 */
const recordedSets = (exercise: Recording, sets: readonly PlannedSet[]): readonly PlannedSet[] => {
  const fields = setFieldsOf(exercise);
  return setsWithOnly(sets, (_set, field) => fields.includes(field));
};

/** The exercise with none of the fields it does not have. */
export const recordedExercise = <F extends Fields>(exercise: F): F => ({
  ...exercise,
  ...absentFrom(exercise),
});

/** What a save writes of the form: nothing the exercise does not record. */
export const recordedForm = <F extends Fields & { readonly sets: readonly PlannedSet[] }>(
  form: F,
): F => ({ ...recordedExercise(form), sets: recordedSets(form, form.sets) });
