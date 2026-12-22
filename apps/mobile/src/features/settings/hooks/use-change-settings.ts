import { COMMAND_KIND, COMMAND_SOURCE, type PayloadOf } from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';
import type { UserSettings } from '@tally/shared/model';
import { useCallback } from 'react';

import { showToast, TOAST_KIND, toastStore } from '@/lib/store/toast-store';
import { useDispatch } from '@/lib/store/use-dispatch';

type SettingsPatch = PayloadOf<typeof COMMAND_KIND.UpdateSettings>;

const REFUSED_ID = 'settings-refused';

/** Says that a choice or a typed number was not taken; nothing changed. */
export const showRefused = (message: MessageRef): void => {
  showToast(toastStore, { id: REFUSED_ID, kind: TOAST_KIND.Refusal, message });
};

/**
 * Changes settings at once (requirements 8), without a message: the row shows the new value, and
 * choosing again is the way back. A value chosen again changes nothing, so it is no command. False
 * when the change was refused, which is said.
 */
export const useChangeSettings = (settings: UserSettings): ((patch: SettingsPatch) => boolean) => {
  const dispatch = useDispatch();
  return useCallback(
    (patch) => {
      const keys = Object.keys(patch) as (keyof SettingsPatch)[];
      if (keys.every((key) => patch[key] === settings[key])) return true;
      const { ok } = dispatch(
        { kind: COMMAND_KIND.UpdateSettings, payload: patch, source: COMMAND_SOURCE.Ui },
        { undoable: false },
      );
      if (!ok) showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
      return ok;
    },
    [dispatch, settings],
  );
};
