import { describe, expect, it } from 'vitest';

import { TABLE_NAME } from '../../model/row-change-tables';
import { createMemoryModel, fixedClock, makeCommand, makeSettings, roundTrip } from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

const clock = fixedClock();

const settings = makeCommand(COMMAND_KIND.UpdateSettings, { theme: 'night', defaultRestSec: 120 });

describe('UpdateSettings', () => {
  it('changes only the given settings; undo restores them', () => {
    const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [makeSettings()] });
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
  it('never mutates the model it reads', () => {
    const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [makeSettings()] });
    const before = model.domainState();
    applyCommand(model, settings, clock);
    expect(model.domainState()).toEqual(before);
  });
});
