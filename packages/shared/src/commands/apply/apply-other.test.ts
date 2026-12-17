import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeSettings,
  roundTrip,
  TEST_ENVELOPE,
} from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

const clock = fixedClock();

const settings = makeCommand(COMMAND_KIND.UpdateSettings, { theme: 'night', defaultRestSec: 120 });

describe('UpdateSettings', () => {
  it('changes only the given settings; undo restores them', () => {
    const model = createMemoryModel({ user_settings: [makeSettings()] });
    const trip = roundTrip(model, settings, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.UpdateSettings,
      payload: { theme: 'chalk', defaultRestSec: 90 },
    });
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses when the settings row is missing', () => {
    expect(applyCommand(createMemoryModel(), settings, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.SettingsNotFound,
    });
  });
});

describe('applyCommand', () => {
  it('refuses a malformed payload, never throws', () => {
    const envelope = {
      ...TEST_ENVELOPE,
      kind: COMMAND_KIND.UpdateSettings,
      payload: { theme: 'x' },
    };
    expect(applyCommand(createMemoryModel(), envelope, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.InvalidPayload,
    });
  });

  it('never mutates the model it reads', () => {
    const model = createMemoryModel({ user_settings: [makeSettings()] });
    const before = model.domainState();
    applyCommand(model, settings, clock);
    expect(model.domainState()).toEqual(before);
  });

  it('keeps every refusal code within the command_log column limit', () => {
    for (const code of Object.values(REFUSAL_REASON)) {
      expect(code).toMatch(/^[a-z][a-z_]*$/);
      expect(code.length).toBeLessThanOrEqual(60);
    }
  });
});
