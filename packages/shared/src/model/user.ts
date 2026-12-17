import { z } from 'zod';

import { LOCALES, THEME_MODE, THEME_NAME, WEIGHT_UNIT } from './constants';
import { positiveSecondsSchema, uuidSchema } from './row-fields';

// Boundary shape of the user's settings row; the type is inferred, never hand-written twice.
// These fields are what UpdateSettings may patch; the row's clocks are the sync's.

export const userSettingsSchema = z.object({
  userId: uuidSchema,
  displayUnit: z.enum(WEIGHT_UNIT),
  defaultRestSec: positiveSecondsSchema,
  progressionEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  vibrationEnabled: z.boolean(),
  /** A timed set past its target signals every this many seconds; null = no repeat. */
  overtimeSignalSec: positiveSecondsSchema.nullable(),
  locale: z.enum(LOCALES).nullable(),
  theme: z.enum(THEME_NAME),
  themeMode: z.enum(THEME_MODE),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;
