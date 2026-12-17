import { describe, expect, it } from 'vitest';

import { makeCommand, TEST_ENVELOPE, TEST_ID } from '../testing';
import { parseCommand, withEnvelope } from './command';
import { IMPLEMENTED_KINDS, isImplementedKind } from './payloads';
import { COMMAND_KIND, COMMAND_KINDS } from './vocabulary';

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

  it('refuses an unknown envelope key', () => {
    expect(parseCommand({ ...update, userId: TEST_ID.User }).ok).toBe(false);
  });

  it('refuses an empty UpdateSettings, a field set to undefined and a value outside its enum', () => {
    const settings = (payload: object) => ({
      ...TEST_ENVELOPE,
      kind: COMMAND_KIND.UpdateSettings,
      payload,
    });
    expect(parseCommand(settings({})).ok).toBe(false);
    expect(parseCommand(settings({ theme: undefined })).ok).toBe(false);
    expect(parseCommand(settings({ theme: 'neon' })).ok).toBe(false);
    expect(parseCommand(settings({ theme: 'night' })).ok).toBe(true);
  });

  it('refuses a payload of another kind', () => {
    expect(parseCommand({ ...update, kind: COMMAND_KIND.LogUiEvent }).ok).toBe(false);
  });

  it('reports the path of every issue and never throws', () => {
    const parsed = parseCommand(withPayload({ defaultRestSec: -1 }));
    expect(parsed.ok ? [] : parsed.issues.map((i) => i.path)).toContain('payload.defaultRestSec');
    expect(parseCommand(null).ok).toBe(false);
    expect(parseCommand('UpdateSettings').ok).toBe(false);
  });
});

describe('implemented kinds', () => {
  it('are vocabulary kinds', () => {
    for (const kind of IMPLEMENTED_KINDS) expect(COMMAND_KINDS).toContain(kind);
  });

  it('narrows by isImplementedKind', () => {
    expect(isImplementedKind(COMMAND_KIND.UpdateSettings)).toBe(true);
    expect(isImplementedKind('Teleport')).toBe(false);
    expect(isImplementedKind('toString')).toBe(false);
  });

  it('withEnvelope completes an inverse into a parseable command', () => {
    const inverse = { kind: COMMAND_KIND.UpdateSettings, payload: { soundEnabled: false } };
    expect(parseCommand(withEnvelope(inverse, TEST_ENVELOPE)).ok).toBe(true);
  });
});
