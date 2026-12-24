import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES } from '@tally/shared/model';
import { router } from 'expo-router';

import { newUuid } from '@/lib/store/new-uuid';
import { showDone } from '@/lib/store/show-message';
import { useGesture } from '@/lib/store/use-gesture';

const source = COMMAND_SOURCE.Ui;

/** What is done to a group itself (requirements 4.8, 4.9); false: it could not be, and nothing changed. */
export const useGroupGestures = () => {
  const gesture = useGesture();
  /** The new group opens. */
  const create = (name: string): boolean => {
    const id = newUuid();
    const payload = { id, placeId: newUuid(), name };
    const input = { kind: COMMAND_KIND.CreateGroup, payload, source };
    if (!gesture(input, { undoable: false })) return false;
    router.push(APP_ROUTES.libraryGroup(id));
    showDone({ key: MESSAGE_KEY.ToastGroupCreated, params: { name } });
    return true;
  };
  return { create };
};
