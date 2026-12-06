import { UI_EVENT_KIND } from '@tally/shared/model';

import { logUiEvent, type UiEventLogger } from './ui-event-log';

// Which screen is on top: entering a screen logs screen_leave for the previous one and
// screen_view for the new one; taps are attributed to the current screen.

export type ScreenTracker = {
  /** The screen now on top; null = none we report (leaves the previous one). */
  readonly enter: (screen: string | null) => void;
  readonly current: () => string | null;
};

export const createScreenTracker = (log: UiEventLogger): ScreenTracker => {
  let current: string | null = null;
  return {
    enter: (screen) => {
      if (screen === current) return;
      if (current !== null) log(UI_EVENT_KIND.ScreenLeave, current, null);
      current = screen;
      if (screen !== null) log(UI_EVENT_KIND.ScreenView, screen, null);
    },
    current: () => current,
  };
};

export const screenTracker: ScreenTracker = createScreenTracker(logUiEvent);
