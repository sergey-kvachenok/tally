import { UI_EVENT_KIND } from '@tally/shared/model';

import { screenTracker } from './screen-tracker';
import { logUiEvent } from './ui-event-log';

/** LogUiEvent tap on the current screen; `element` is the control's testID. */
export const trackTap = (element: string): void => {
  const screen = screenTracker.current();
  if (screen !== null) logUiEvent(UI_EVENT_KIND.Tap, screen, element);
};
