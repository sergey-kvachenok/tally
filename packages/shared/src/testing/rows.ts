import { LOCALE } from '../model/constants';
import { initialSettings, type UserSettings } from '../model/user';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids; a test overrides only
// what it is about.

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  ...initialSettings(TEST_ID.User, LOCALE.Ru),
  ...overrides,
});
