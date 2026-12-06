import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeSettings,
  roundTrip,
  TEST_ENVELOPE,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

const clock = fixedClock();

const uiEvent = makeCommand(
  COMMAND_KIND.LogUiEvent,
  {
    eventId: testUuid(200),
    kind: 'tap',
    screen: 'today',
    element: 'start',
    occurredAt: testIsoAt(1),
  },
  { priority: 'low' },
);
const settings = makeCommand(COMMAND_KIND.UpdateSettings, { theme: 'night', defaultRestSec: 120 });

describe('LogUiEvent', () => {
  it('appends one ui_events row from the dispatching device, no inverse', () => {
    const model = createMemoryModel();
    const result = model.execute(uiEvent, clock);
    expect(result.ok && result.inverse).toBeUndefined();
    expect(model.rows('ui_events')).toEqual([
      {
        id: testUuid(200),
        userId: TEST_ID.User,
        deviceId: TEST_ID.Device,
        kind: 'tap',
        screen: 'today',
        element: 'start',
        occurredAt: testIsoAt(1),
      },
    ]);
  });

  it('replaying the same event leaves one row', () => {
    const model = createMemoryModel();
    model.execute(uiEvent, clock);
    model.execute(uiEvent, clock);
    expect(model.rows('ui_events')).toHaveLength(1);
  });
});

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
  it('refuses a vocabulary kind no slice implemented yet, never throws', () => {
    const envelope = { ...TEST_ENVELOPE, kind: COMMAND_KIND.PauseWorkout, payload: { rpe: 8 } };
    expect(applyCommand(createMemoryModel(), envelope, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.KindNotImplemented,
    });
  });

  it('refuses a malformed payload of an implemented kind', () => {
    const envelope = { ...TEST_ENVELOPE, kind: COMMAND_KIND.StartSet, payload: { setId: 'x' } };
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
