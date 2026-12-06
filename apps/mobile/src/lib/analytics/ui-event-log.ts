import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { UiEventKind } from '@tally/shared/model';

import type { Dispatch } from '../store/dispatch-types';
import { dispatchCommand } from '../store/dispatcher-registry';

export type UiEventLogger = (kind: UiEventKind, screen: string, element: string | null) => void;

/**
 * LogUiEvent through dispatch (priority low by kind). Telemetry is not user-facing: an
 * event before the runtime is ready (not_ready) is dropped, never retried.
 */
export const createUiEventLogger =
  (dispatch: Dispatch): UiEventLogger =>
  (kind, screen, element) => {
    dispatch({
      kind: COMMAND_KIND.LogUiEvent,
      source: COMMAND_SOURCE.Ui,
      payload: ({ newId, now }) => ({ eventId: newId(), kind, screen, element, occurredAt: now }),
    });
  };

export const logUiEvent: UiEventLogger = createUiEventLogger(dispatchCommand);
