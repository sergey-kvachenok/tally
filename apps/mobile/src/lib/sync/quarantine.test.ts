import { type Command, COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { makeSettings, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { selectIsOfflineIndicatorOn } from '../store/selectors';
import { asServerRow, createEngineHarness } from './testing/engine-harness';
import type { FakeServer } from './testing/fakes';

// A rule refusal never deletes what the phone wrote: the commands wait in the quarantine,
// their rows stay, later commands go on, and only the user's "Retry" or "Discard" ends it.

const themeNight = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { theme: 'night' as const },
};

const soundOff = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: false },
};

/** Refuses the commands that change one of `fields` with settings_not_found, applies the rest. */
const refuseFields = (server: FakeServer, fields: readonly string[]) => {
  server.answer = (c: Command) =>
    Object.keys(c.payload).some((key) => fields.includes(key))
      ? {
          commandId: c.commandId,
          result: COMMAND_RESULT.Refused,
          refusalReason: REFUSAL_REASON.SettingsNotFound,
        }
      : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
};

/** Two settings changes made offline (the engine harness seeds the settings row). */
const changed = () => {
  const harness = createEngineHarness();
  for (const input of [themeNight, soundOff]) expect(harness.h.dispatch(input).ok).toBe(true);
  return harness;
};

const localSettings = (harness: ReturnType<typeof changed>) =>
  harness.h.db.all('select theme, sound_enabled from user_settings');

describe('quarantine of rule refusals', () => {
  it('a refused change keeps its row as the phone wrote it and every outbox entry', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme', 'soundEnabled']);
    await harness.goOnline();
    expect(localSettings(harness)).toEqual([{ theme: 'night', sound_enabled: 0 }]);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 2 });
    expect(harness.h.store.getState().settings?.theme).toBe('night');
  });

  it('later commands are still sent after a refused one', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme']);
    await harness.goOnline();
    expect(harness.server.received.map((c) => Object.keys(c.payload))).toEqual([
      ['theme'],
      ['soundEnabled'],
    ]);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 1 });
  });

  it('quarantined commands are not pending: the offline indicator goes off', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme']);
    await harness.goOnline();
    const { sync } = harness.h.store.getState();
    expect(sync).toMatchObject({ pendingNormal: 0, quarantined: 1 });
    expect(selectIsOfflineIndicatorOn(harness.h.store.getState())).toBe(false);
  });

  it('a pull does not overwrite a row a quarantined command holds', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme']);
    harness.server.rows.user_settings = [
      asServerRow({
        ...makeSettings({ theme: 'clay' }),
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ];
    await harness.goOnline();
    expect(await harness.engine.pull()).toMatchObject({ ok: true });
    expect(harness.h.db.all('select theme from user_settings')).toEqual([{ theme: 'night' }]);
    expect(harness.h.db.all('select id from pull_deferred')).toEqual([{ id: TEST_ID.User }]);
  });

  it('a restart shows the quarantined commands again', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme']);
    await harness.goOnline();
    harness.engine.stop();
    const again = createEngineHarness({ db: harness.h.db });
    expect(again.h.store.getState().sync.quarantined).toBe(1);
  });

  it('"Retry" sends the quarantined commands again, in order', async () => {
    const harness = changed();
    refuseFields(harness.server, ['theme', 'soundEnabled']);
    await harness.goOnline();
    refuseFields(harness.server, []);
    harness.engine.retryUnsaved();
    expect(harness.h.store.getState().sync).toMatchObject({ quarantined: 0, pendingNormal: 2 });
    await harness.engine.refresh();
    expect(harness.server.received.slice(2).map((c) => Object.keys(c.payload))).toEqual([
      ['theme'],
      ['soundEnabled'],
    ]);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
  });
});
