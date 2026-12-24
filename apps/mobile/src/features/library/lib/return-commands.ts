import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { groupFieldsOf, type GroupKey } from '@tally/shared/model';

import type { DispatchInput } from '@/lib/store/dispatch-types';

// What brings something back from the archive (requirements 4.9), from its list, its own screen or form.

const source = COMMAND_SOURCE.Ui;

/** An exercise that is there by itself. */
export const returnExercise = (
  id: string,
): DispatchInput<typeof COMMAND_KIND.UnarchiveCatalogExercise> => ({
  kind: COMMAND_KIND.UnarchiveCatalogExercise,
  payload: { exerciseSlug: id },
  source,
});

/** A group, with its exercises. */
export const returnGroup = (key: GroupKey): DispatchInput<typeof COMMAND_KIND.UnarchiveGroup> => ({
  kind: COMMAND_KIND.UnarchiveGroup,
  payload: groupFieldsOf(key),
  source,
});
