import { EMPTY_EXERCISE_SETTINGS, type PlannedSet, type SetValues } from '../model/exercise';
import type { ExerciseType } from '../model/exercise-constants';
import { NO_GROUP } from '../model/group';
import { EXERCISE_PART, type ExercisePart, type PartFields, picked } from './exercise-parts';
import { mayRecord, type Recording, type SetField, setFieldsOf } from './exercise-type';
import { distanceIn, weightIn } from './set-editor';

// A saved exercise holds only what its type and its chosen fields record (requirements 2.1, 2.3). The
// open form may hold more, so that a choice taken back finds the values that were there.

type Fields = PartFields & { readonly type: ExerciseType };

/** What a field holds when the exercise does not have it. */
const NONE: PartFields = { ...EMPTY_EXERCISE_SETTINGS, ...NO_GROUP };

const absentFrom = (exercise: Recording): Partial<PartFields> =>
  Object.values<ExercisePart>(EXERCISE_PART).reduce<Partial<PartFields>>(
    (absent, { isOf, fields }) =>
      isOf(exercise) ? absent : { ...absent, ...picked(NONE, fields) },
    {},
  );

/** The fields that hold something the exercise does not have. */
export const foreignFields = (exercise: Fields): readonly (keyof Fields)[] =>
  (Object.entries(absentFrom(exercise)) as [keyof Fields, unknown][]).flatMap(([field, none]) =>
    exercise[field] === none ? [] : [field],
  );

/** The sets with only the numbers that are to stay. */
const setsWithOnly = <S extends SetValues>(
  sets: readonly S[],
  stays: (set: S, field: SetField) => boolean,
): readonly S[] =>
  sets.map((set) => {
    const left = (field: SetField) => (stays(set, field) ? set[field] : null);
    return {
      ...set,
      ...weightIn(left('weight'), set.weightUnit),
      ...distanceIn(left('distance'), set.distanceUnit),
      reps: left('reps'),
      timeSec: left('timeSec'),
    };
  });

/** The stored sets with only what the exercise may hold: a form with anything else is refused. */
export const allowedSets = <S extends SetValues>(
  exercise: Recording,
  sets: readonly S[],
): readonly S[] => setsWithOnly(sets, (set, field) => mayRecord(exercise, set, field));

/** Whether every number of a field the exercise records is within its bounds; other fields do not count. */
export const isWithinBounds = (exercise: Recording, set: SetValues): boolean =>
  setFieldsOf(exercise).every((field) => mayRecord(exercise, set, field));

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
