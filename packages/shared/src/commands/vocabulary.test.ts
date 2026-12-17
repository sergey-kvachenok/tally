import { describe, expect, it } from 'vitest';

import { commandEnvelopeSchema } from './envelope';
import { COMMAND_KIND } from './vocabulary';

describe('command vocabulary', () => {
  it('parses a well-formed envelope and refuses an unknown kind', () => {
    const base = {
      commandId: '7f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      clientTs: '2026-01-01T00:00:00.000Z',
      deviceId: '0f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      source: 'ui',
      payload: { restTimerEnabled: false },
    };
    expect(
      commandEnvelopeSchema.safeParse({ ...base, kind: COMMAND_KIND.UpdateSettings }).success,
    ).toBe(true);
    expect(commandEnvelopeSchema.safeParse({ ...base, kind: 'Teleport' }).success).toBe(false);
  });
});
