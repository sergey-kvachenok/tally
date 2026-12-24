import { COMMAND_KIND, COMMAND_SOURCE, type PayloadOf } from '@tally/shared/commands';
import type { UserSettings } from '@tally/shared/model';
import { useCallback } from 'react';

import { useGesture } from '@/lib/store/use-gesture';

type SettingsPatch = PayloadOf<typeof COMMAND_KIND.UpdateSettings>;

/**
 * Changes settings at once (requirements 8), without a message: the row shows the new value, and
 * choosing again is the way back. A value chosen again changes nothing, so it is no command. False
 * when the change was refused, which is said.
 */
export const useChangeSettings = (settings: UserSettings): ((patch: SettingsPatch) => boolean) => {
  const gesture = useGesture();
  return useCallback(
    (patch) => {
      const keys = Object.keys(patch) as (keyof SettingsPatch)[];
      if (keys.every((key) => patch[key] === settings[key])) return true;
      return gesture(
        { kind: COMMAND_KIND.UpdateSettings, payload: patch, source: COMMAND_SOURCE.Ui },
        { undoable: false },
      );
    },
    [gesture, settings],
  );
};
