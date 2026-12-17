import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { applied, previousValues, refuse, updateRow } from './row-change-builders';

/** Settings: only the given fields change; undo restores their previous values. */
export const applyUpdateSettings: Applier<typeof COMMAND_KIND.UpdateSettings> = (
  model,
  command,
) => {
  const settings = model.getSettings(model.userId);
  if (settings === null) return refuse(REFUSAL_REASON.SettingsNotFound);
  const patch = command.payload;
  return applied([updateRow(TABLE_NAME.UserSettings, settings.userId, patch, command)], {
    kind: COMMAND_KIND.UpdateSettings,
    payload: previousValues(settings, patch),
  });
};
