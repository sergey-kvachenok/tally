import { COMMAND_KIND, COMMAND_PRIORITY } from '@tally/shared/commands';
import { TAB, UI_EVENT_KIND } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { readOutboxBatch } from '../db/outbox';
import { createHarness } from '../store/testing/harness';
import { createScreenTracker } from './screen-tracker';
import { createUiEventLogger } from './ui-event-log';

const loggedEvents = (h: ReturnType<typeof createHarness>) =>
  readOutboxBatch(h.db, 100).map((entry) => {
    const command = JSON.parse(entry.envelope) as {
      kind: string;
      priority: string;
      payload: { kind: string; screen: string; element: string | null };
    };
    expect(command.kind).toBe(COMMAND_KIND.LogUiEvent);
    expect(command.priority).toBe(COMMAND_PRIORITY.Low);
    return [command.payload.kind, command.payload.screen, command.payload.element];
  });

describe('screen events', () => {
  it('dispatches screen_view, then screen_leave + screen_view on navigation', () => {
    const h = createHarness();
    const tracker = createScreenTracker(createUiEventLogger(h.dispatch));
    tracker.enter(TAB.Today);
    tracker.enter(TAB.Today);
    tracker.enter(TAB.Library);
    tracker.enter(null);
    expect(loggedEvents(h)).toEqual([
      [UI_EVENT_KIND.ScreenView, TAB.Today, null],
      [UI_EVENT_KIND.ScreenLeave, TAB.Today, null],
      [UI_EVENT_KIND.ScreenView, TAB.Library, null],
      [UI_EVENT_KIND.ScreenLeave, TAB.Library, null],
    ]);
    expect(tracker.current()).toBeNull();
  });

  it('logs a tap with its element and never keeps the indicator on', () => {
    const h = createHarness();
    h.store.setState({ sync: { ...h.store.getState().sync, online: true } });
    const log = createUiEventLogger(h.dispatch);
    log(UI_EVENT_KIND.Tap, TAB.Today, 'start-workout');
    expect(loggedEvents(h)).toEqual([[UI_EVENT_KIND.Tap, TAB.Today, 'start-workout']]);
    expect(h.store.getState().sync.pendingNormal).toBe(0);
  });
});
