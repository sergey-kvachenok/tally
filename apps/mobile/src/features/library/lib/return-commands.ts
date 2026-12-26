import { COMMAND_KIND } from '@tally/shared/commands';
import { groupFieldsOf, type GroupKey } from '@tally/shared/model';

import type { DispatchInput } from '@/lib/store/dispatch-types';

// What brings something back from the archive (requirements 4.9), from its list, its own screen or form.

/** An exercise that is there by itself; `editsId` is a new id (UnarchiveCatalogExercise). */
export const returnExercise = (
  id: string,
  editsId: string,
): DispatchInput<typeof COMMAND_KIND.UnarchiveCatalogExercise> => ({
  kind: COMMAND_KIND.UnarchiveCatalogExercise,
  payload: { exerciseSlug: id, editsId },
});

/** A group, with its exercises. */
export const returnGroup = (key: GroupKey): DispatchInput<typeof COMMAND_KIND.UnarchiveGroup> => ({
  kind: COMMAND_KIND.UnarchiveGroup,
  payload: groupFieldsOf(key),
});
