import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { Group } from '@tally/shared/exercise';
import { groupFieldsOf, type GroupKey } from '@tally/shared/model';

// Relative: the tests in supabase/tests dispatch this too, and know no alias.
import type { DispatchInput } from '../../../lib/store/dispatch-types';

/**
 * The groups outside the archive in the order `keys` (requirements «4.1а»). `groups` are all of the
 * account's: any of them may need a row of its place, so there is an id for each.
 */
export const orderGroups = (
  keys: readonly GroupKey[],
  groups: readonly Group[],
): DispatchInput<typeof COMMAND_KIND.OrderGroups> => ({
  kind: COMMAND_KIND.OrderGroups,
  payload: ({ newId }) => ({
    order: keys.map(groupFieldsOf),
    placeIds: groups.map(() => newId()),
  }),
  source: COMMAND_SOURCE.Ui,
});
