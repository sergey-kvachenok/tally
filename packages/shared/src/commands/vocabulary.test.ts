import { describe, expect, it } from 'vitest';

import { commandEnvelopeSchema } from './envelope';
import { COMMAND_KIND, COMMAND_KINDS, COMMAND_SPECS } from './vocabulary';

describe('command vocabulary', () => {
  it('has a spec for every kind and no extra kinds', () => {
    expect(Object.keys(COMMAND_SPECS).sort()).toEqual([...COMMAND_KINDS].sort());
  });

  it('allows voice only for commands with an inverse (plan §5 rule) or local ones', () => {
    for (const [kind, s] of Object.entries(COMMAND_SPECS)) {
      if (s.voice) expect(s.inverse !== null || s.local, kind).toBe(true);
    }
  });

  it('makes StartSet voice-enabled and its own inverse', () => {
    expect(COMMAND_SPECS[COMMAND_KIND.StartSet]).toEqual({
      voice: true,
      local: false,
      inverse: COMMAND_KIND.StartSet,
      telemetry: false,
    });
  });

  it('keeps every inverse inside the vocabulary', () => {
    for (const s of Object.values(COMMAND_SPECS)) {
      if (s.inverse !== null) expect(COMMAND_KINDS).toContain(s.inverse);
    }
  });

  it('parses a well-formed envelope and refuses an unknown kind', () => {
    const base = {
      commandId: '7f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      clientTs: '2026-01-01T00:00:00.000Z',
      deviceId: '0f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f',
      source: 'ui',
      priority: 'normal',
      payload: { workoutId: '1f3b0b8e-2b1a-4c3d-9e8f-1a2b3c4d5e6f' },
    };
    expect(commandEnvelopeSchema.safeParse({ ...base, kind: COMMAND_KIND.LogSet }).success).toBe(
      true,
    );
    expect(commandEnvelopeSchema.safeParse({ ...base, kind: 'Teleport' }).success).toBe(false);
  });
});
