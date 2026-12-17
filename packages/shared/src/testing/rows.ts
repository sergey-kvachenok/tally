import { LOCALE } from '../model/constants';
import { DEFAULT_SETTINGS, type UserSettings } from '../model/user';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids; a test overrides only
// what it is about.

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  userId: TEST_ID.User,
  locale: LOCALE.Ru,
  ...DEFAULT_SETTINGS,
  ...overrides,
});
