import { describe, expect, it, vi } from 'vitest';

import { keepUserIdOnly } from './error-reporting';

vi.mock('@sentry/react-native', () => ({}));
vi.mock('expo-updates', () => ({ runtimeVersion: null }));
vi.mock('expo-constants', () => ({ default: {} }));

describe('keepUserIdOnly', () => {
  it('keeps the user id and drops IP, email and name', () => {
    const event = {
      message: 'boom',
      user: { id: 'user-1', ip_address: '10.0.0.1', email: 'a@b.c', username: 'name' },
    };
    expect(keepUserIdOnly(event)).toEqual({ message: 'boom', user: { id: 'user-1' } });
  });

  it('drops a user without an id entirely', () => {
    expect(keepUserIdOnly({ message: 'boom', user: { ip_address: '10.0.0.1' } })).toEqual({
      message: 'boom',
    });
  });
});
