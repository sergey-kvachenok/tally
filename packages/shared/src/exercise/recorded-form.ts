import { cardioFlagsOf } from '../model/cardio-fields';
import type { ExerciseSettings, PlannedSet } from '../model/exercise';
import type { ExerciseType, MuscleGroup } from '../model/exercise-constants';
import { NO_EQUIPMENT, NO_WEIGHT_STEP } from './exercise-settings';
import {
  hasDistance,
  hasEquipment,
  hasTime,
  hasWeight,
  isCardio,
  mayRecord,
  type Recording,
  type SetField,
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
  { isOf: (exercise) => !isCardio(exercise), without: { muscleGroup: null } },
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

/** The sets with only what the exercise records. */
export const recordedSets = (
  exercise: Recording,
  sets: readonly PlannedSet[],
): readonly PlannedSet[] =>
  sets.map((set) => {
    const recorded = (field: SetField) => (mayRecord(exercise, set, field) ? set[field] : null);
    return {
      id: set.id,
      ...weightIn(recorded('weight'), set.weightUnit),
      ...distanceIn(recorded('distance'), set.distanceUnit),
      reps: recorded('reps'),
      timeSec: recorded('timeSec'),
      isCustomized: set.isCustomized,
    };
  });

/** What a save writes of the form: nothing the exercise does not record. */
export const recordedForm = <F extends Fields & { readonly sets: readonly PlannedSet[] }>(
  form: F,
): F => ({ ...form, ...absentFrom(form), sets: recordedSets(form, form.sets) });
