import { DEFAULT_CARDIO_FIELDS, isCardio } from '@tally/shared/exercise';
import {
  CARDIO_FIELD,
  type CardioField,
  cardioFlagsOf,
  EXERCISE_TYPE,
  type ExerciseType,
} from '@tally/shared/model';

import { EXERCISE_TYPES } from '@/features/library';

import type { ExercisePlace } from './exercise-draft';

/** What the form lets the user choose. */
export type Offered = {
  readonly types: readonly ExerciseType[];
  readonly cardioFields: readonly CardioField[];
  /** What cardio records at first. */
  readonly firstCardioFields: readonly CardioField[];
  readonly takes: ExercisePlace['takes'];
};

const takesAll = (): boolean => true;

/** The choices of a form: only those that make an exercise its place takes; the library takes all. */
export const offeredBy = (place: ExercisePlace | null): Offered => {
  const takes = place?.takes ?? takesAll;
  const cardioFields = Object.values(CARDIO_FIELD).filter((field) =>
    takes({ type: EXERCISE_TYPE.Cardio, ...cardioFlagsOf([field]) }),
  );
  return {
    types: EXERCISE_TYPES.filter((type) =>
      isCardio({ type }) ? cardioFields.length > 0 : takes({ type, ...cardioFlagsOf([]) }),
    ),
    cardioFields,
    firstCardioFields: DEFAULT_CARDIO_FIELDS.filter((field) => cardioFields.includes(field)),
    takes,
  };
};
