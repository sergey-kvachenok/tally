import { describe, expect, it } from 'vitest';

import { REFUSAL_REASON, REFUSAL_REASON_MAX_LENGTH, SERVER_ONLY_REFUSAL_REASONS } from './refusal';

const SNAKE_CASE = /^[a-z]+(?:_[a-z]+)*$/;

describe('refusal codes', () => {
  it('are unique snake_case codes that fit command_log.refusal_reason', () => {
    const codes = Object.values(REFUSAL_REASON);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toMatch(SNAKE_CASE);
      expect(code.length).toBeLessThanOrEqual(REFUSAL_REASON_MAX_LENGTH);
    }
  });

  it('include the server-only codes the phone reads back', () => {
    expect(SERVER_ONLY_REFUSAL_REASONS).toEqual([
      REFUSAL_REASON.DeviceNotRegistered,
      REFUSAL_REASON.ApplyFailed,
    ]);
  });
});
