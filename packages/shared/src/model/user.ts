import { z } from 'zod';

import {
  DEFAULT_REST_SEC,
  type Locale,
  DEFAULT_THEME,
  DEFAULT_THEME_MODE,
  DISTANCE_UNIT,
  LOCALES,
  THEME_MODE,
  THEME_NAME,
  TIMER_SIGNAL,
  WEIGHT_UNIT,
} from './constants';
import { restSecondsSchema, uuidSchema } from './row-fields';

// Boundary shape of the user's settings row (requirements 8); the type is inferred, never
// hand-written twice. These fields are what UpdateSettings may patch; the store fills the
// row's clocks.

export const userSettingsSchema = z.object({
  userId: uuidSchema,
  /** The interface language, never null (requirements 8 «Язык»). */
  locale: z.enum(LOCALES),
  theme: z.enum(THEME_NAME),
  themeMode: z.enum(THEME_MODE),
  timerSignal: z.enum(TIMER_SIGNAL),
  weightUnit: z.enum(WEIGHT_UNIT),
  distanceUnit: z.enum(DISTANCE_UNIT),
  restTimerEnabled: z.boolean(),
  defaultRestSec: restSecondsSchema,
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

/**
 * The values a settings row starts with when it is created (requirements 8). The language is not
 * among them: the phone resolves it from its own (FALLBACK_LOCALE when unsupported). The units are
 * the prototype's initial state; the requirements name no default for them.
 */
export const DEFAULT_SETTINGS: Readonly<Omit<UserSettings, 'userId' | 'locale'>> = {
  theme: DEFAULT_THEME,
  themeMode: DEFAULT_THEME_MODE,
  timerSignal: TIMER_SIGNAL.Vibration,
  weightUnit: WEIGHT_UNIT.Kg,
  distanceUnit: DISTANCE_UNIT.Km,
  restTimerEnabled: true,
  defaultRestSec: DEFAULT_REST_SEC,
};

/** A new settings row of `userId`: the defaults and the language the phone resolved. */
export const initialSettings = (userId: string, locale: Locale): UserSettings => ({
  userId,
  locale,
  ...DEFAULT_SETTINGS,
});
