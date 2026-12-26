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
import { restSecondsSchema } from './row-fields';

// Boundary shape of the user's settings row (requirements 8); the type is inferred, never
// hand-written twice. Every field but the key is what UpdateSettings may patch.

/** The one row there is: its key has one value, so the table takes no second row. */
export const SETTINGS_ROW = { Phone: 'phone' } as const;

export const userSettingsSchema = z.object({
  id: z.enum(SETTINGS_ROW),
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
export const DEFAULT_SETTINGS: Readonly<Omit<UserSettings, 'id' | 'locale'>> = {
  theme: DEFAULT_THEME,
  themeMode: DEFAULT_THEME_MODE,
  timerSignal: TIMER_SIGNAL.Vibration,
  weightUnit: WEIGHT_UNIT.Kg,
  distanceUnit: DISTANCE_UNIT.Km,
  restTimerEnabled: true,
  defaultRestSec: DEFAULT_REST_SEC,
};

/** A new settings row: the defaults and the language the phone resolved. */
export const initialSettings = (locale: Locale): UserSettings => ({
  id: SETTINGS_ROW.Phone,
  locale,
  ...DEFAULT_SETTINGS,
});
