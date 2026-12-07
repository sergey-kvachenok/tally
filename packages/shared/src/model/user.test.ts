import { describe, expect, it } from 'vitest';

import { USER_STATUS } from './constants';
import { profileSchema, userSettingsRowSchema } from './user';

describe('profileSchema', () => {
  it('accepts a freshly created anonymous profile', () => {
    const parsed = profileSchema.safeParse({
      id: '7f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      status: USER_STATUS.Active,
      createdAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
      anonymizedAt: null,
      linkReminderDismissed: false,
    });
    expect(parsed.success).toBe(true);
  });

  it('refuses an unknown status instead of clamping it', () => {
    const parsed = profileSchema.safeParse({
      id: '7f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      status: 'paused',
      createdAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
      anonymizedAt: null,
      linkReminderDismissed: false,
    });
    expect(parsed.success).toBe(false);
  });
});

describe('userSettingsRowSchema', () => {
  const settings = {
    userId: '7f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
    displayUnit: 'kg',
    defaultRestSec: 90,
    progressionEnabled: true,
    soundEnabled: true,
    vibrationEnabled: true,
    overtimeSignalSec: 10,
    locale: null,
    theme: 'chalk',
    themeMode: 'system',
  };

  it('accepts a settings row with its clocks', () => {
    const row = {
      ...settings,
      updatedAt: '2026-01-01T00:00:00Z',
      clientTs: '2026-01-01T00:00:00Z',
    };
    expect(userSettingsRowSchema.safeParse(row).success).toBe(true);
  });

  it('refuses a row without the LWW clock', () => {
    expect(
      userSettingsRowSchema.safeParse({ ...settings, updatedAt: '2026-01-01T00:00:00Z' }).success,
    ).toBe(false);
  });
});
