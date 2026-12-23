import { z } from 'zod';

import { CARDIO_FIELD, type CardioField } from './exercise-constants';

// What a cardio exercise records, as its row holds it: a flag per field, the same on an entry of the
// catalog and on the user's own exercise.

export const CARDIO_FLAG = {
  [CARDIO_FIELD.Distance]: 'recordsDistance',
  [CARDIO_FIELD.Time]: 'recordsTime',
  [CARDIO_FIELD.Reps]: 'recordsReps',
} as const satisfies Readonly<Record<CardioField, string>>;
type CardioFlag = (typeof CARDIO_FLAG)[CardioField];

export const cardioFlagsShape = {
  recordsDistance: z.boolean(),
  recordsTime: z.boolean(),
  recordsReps: z.boolean(),
} as const satisfies Readonly<Record<CardioFlag, z.ZodBoolean>>;
const cardioFlagsSchema = z.object(cardioFlagsShape);
export type CardioFlags = Readonly<z.infer<typeof cardioFlagsSchema>>;

/** The flags of a row that records `fields`. */
export const cardioFlagsOf = (fields: readonly CardioField[]): CardioFlags =>
  cardioFlagsSchema.parse(
    Object.fromEntries(
      Object.values(CARDIO_FIELD).map((field) => [CARDIO_FLAG[field], fields.includes(field)]),
    ),
  );

/** What a row with `flags` records, in the order of CARDIO_FIELD. */
export const cardioFieldsOf = (flags: CardioFlags): readonly CardioField[] =>
  Object.values(CARDIO_FIELD).filter((field) => flags[CARDIO_FLAG[field]]);
