import { TABLE_NAME } from '../../model/table-name';
import type { UiEvent } from '../../model/ui-event';
import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { applied, upsertRow } from './row-change-builders';

/** Telemetry: one append-only ui_events row; no inverse, nothing to undo. */
export const applyLogUiEvent: Applier<typeof COMMAND_KIND.LogUiEvent> = (model, command) => {
  const { eventId, ...event } = command.payload;
  const row: UiEvent = { id: eventId, userId: model.userId, deviceId: command.deviceId, ...event };
  return applied([upsertRow(TABLE_NAME.UiEvents, row, command)]);
};
