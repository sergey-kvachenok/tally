import { COMMAND_KIND } from '@tally/shared/commands';
import { groupFieldsOf, type GroupKey, type NamedExercise } from '@tally/shared/model';

import type { DispatchInput } from '@/lib/store/dispatch-types';

// What brings something back from the archive (requirements 4.9), from its list, its own screen or form.

/** An exercise that is there by itself; `editsId` is a new id (UnarchiveExercise). */
export const returnExercise = (
  exercise: NamedExercise,
  editsId: string,
): DispatchInput<typeof COMMAND_KIND.UnarchiveExercise> => ({
  kind: COMMAND_KIND.UnarchiveExercise,
  payload: { ...exercise, editsId },
});

/** A group, with its exercises. */
export const returnGroup = (key: GroupKey): DispatchInput<typeof COMMAND_KIND.UnarchiveGroup> => ({
  kind: COMMAND_KIND.UnarchiveGroup,
  payload: groupFieldsOf(key),
});
