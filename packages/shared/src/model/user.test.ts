import { describe, expect, it } from 'vitest';

import { USER_STATUS } from './constants';
import { profileSchema } from './user';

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
