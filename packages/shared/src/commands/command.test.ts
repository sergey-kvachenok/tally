import { describe, expect, it } from 'vitest';

import { makeCommand, TEST_ID } from '../testing';
import { parseCommand } from './command';
import { COMMAND_KIND } from './vocabulary';

const update = makeCommand(COMMAND_KIND.UpdateSettings, { theme: 'night', defaultRestSec: 120 });

const withPayload = (payload: object) => ({
  ...update,
  payload: { ...update.payload, ...payload },
});

describe('parseCommand', () => {
  it('parses a well-formed UpdateSettings', () => {
    const parsed = parseCommand(JSON.parse(JSON.stringify(update)));
    expect(parsed).toEqual({ ok: true, command: update });
  });

  it('refuses an unknown payload key', () => {
    expect(parseCommand(withPayload({ mood: 'great' })).ok).toBe(false);
  });

  it('refuses an unknown key beside the payload, and an unknown kind', () => {
    expect(parseCommand({ ...update, userId: TEST_ID.User }).ok).toBe(false);
    expect(parseCommand({ ...update, kind: 'Teleport' }).ok).toBe(false);
  });

  it('refuses an empty UpdateSettings, a field set to undefined and a value outside its enum', () => {
    const settings = (payload: object) => ({
      kind: COMMAND_KIND.UpdateSettings,
      payload,
    });
    expect(parseCommand(settings({})).ok).toBe(false);
    expect(parseCommand(settings({ theme: undefined })).ok).toBe(false);
    expect(parseCommand(settings({ theme: 'neon' })).ok).toBe(false);
    expect(parseCommand(settings({ theme: 'night' })).ok).toBe(true);
  });

  it('reports the path of every issue and never throws', () => {
    const parsed = parseCommand(withPayload({ defaultRestSec: -1 }));
    expect(parsed.ok ? [] : parsed.issues.map((i) => i.path)).toContain('payload.defaultRestSec');
    expect(parseCommand(null).ok).toBe(false);
    expect(parseCommand('UpdateSettings').ok).toBe(false);
  });
});
