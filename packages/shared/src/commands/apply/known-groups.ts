import {
  type Group,
  groupOf,
  type GroupRows,
  groupsInOrder,
  isLiveGroup,
  takesExercises,
} from '../../exercise/groups';
import { type GroupFields, groupKeyOf } from '../../model/group';
import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

/** The rows about the groups of the account. */
export const groupRowsOf = (model: ReadModel): GroupRows => ({
  own: model.rows(TABLE_NAME.OwnGroups),
  places: model.rows(TABLE_NAME.GroupPlaces),
  archived: model.rows(TABLE_NAME.ArchivedGroups),
});

/** The groups of the account, of both kinds, in their order. */
export const knownGroups = (model: ReadModel): readonly Group[] =>
  groupsInOrder(groupRowsOf(model));

type GroupCheck = (groups: readonly Group[], fields: GroupFields) => ApplyRefusal | null;

const refusalUnless =
  (isAllowed: (group: Group) => boolean): GroupCheck =>
  (groups, fields) => {
    if (groupKeyOf(fields) === null) return null;
    const group = groupOf(groups, fields);
    if (group === null) return refuse(REFUSAL_REASON.GroupNotFound);
    return isAllowed(group) ? null : refuse(REFUSAL_REASON.GroupArchived);
  };

/** Why no exercise may be put into the group `fields` name; null: it may, or they name none. */
export const putRefusal: GroupCheck = refusalUnless(takesExercises);

/** Why the group `fields` name may not be changed itself; null: it may. */
export const groupRefusal: GroupCheck = refusalUnless(isLiveGroup);
