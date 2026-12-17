import { THEME_MODE, THEME_NAME, WEIGHT_UNIT } from '../model/constants';
import type { UserSettings } from '../model/user';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids; a test overrides only
// what it is about.

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  userId: TEST_ID.User,
  displayUnit: WEIGHT_UNIT.Kg,
  defaultRestSec: 90,
  progressionEnabled: true,
  soundEnabled: true,
  vibrationEnabled: true,
  overtimeSignalSec: 10,
  locale: null,
  theme: THEME_NAME.Chalk,
  themeMode: THEME_MODE.System,
  ...overrides,
});
