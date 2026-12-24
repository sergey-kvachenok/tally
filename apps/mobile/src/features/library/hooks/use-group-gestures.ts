import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { Group } from '@tally/shared/exercise';
import { groupArchivedMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, groupFieldsOf, type GroupKey, TAB } from '@tally/shared/model';
import { router } from 'expo-router';

import { newUuid } from '@/lib/store/new-uuid';
import { showDone } from '@/lib/store/show-message';
import { readAppState } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import { groupsOf } from '../lib/library';
import { returnGroup } from '../lib/return-commands';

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
  /** The new name says itself: nothing else is said. */
  const rename = (id: GroupKey, name: string): boolean =>
    gesture({ kind: COMMAND_KIND.RenameGroup, payload: { id, name }, source }, { undoable: false });
  /** The library opens; `count` is how many exercises went with the group. */
  const archive = (group: Group, count: number): void => {
    const payload = { id: newUuid(), ...groupFieldsOf(group.key) };
    const isArchived = gesture(
      { kind: COMMAND_KIND.ArchiveGroup, payload, source },
      { message: groupArchivedMessage(group, count) },
    );
    if (isArchived) router.dismissTo(APP_ROUTES.tab(TAB.Library));
  };
  /** It comes back with its exercises. */
  const bringBack = (key: GroupKey): boolean => gesture(returnGroup(key));
  /** The groups outside the archive in a new order; an order that could not be saved is said. */
  const order = (keys: readonly GroupKey[]): void => {
    const payload = {
      order: keys.map(groupFieldsOf),
      placeIds: readAppState(groupsOf).map(newUuid),
    };
    gesture({ kind: COMMAND_KIND.OrderGroups, payload, source }, { undoable: false });
  };
  return { create, rename, archive, bringBack, order };
};
