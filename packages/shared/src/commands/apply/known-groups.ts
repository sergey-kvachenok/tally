import { type Group, groupOf, groupsInOrder } from '../../exercise/groups';
import { type GroupFields, groupKeyOf } from '../../model/group';
import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import type { ApplyRefusal } from './apply-result';
import type { ReadModel } from './read-model';
import { refuse } from './row-change-builders';

/** The groups of the account, of both kinds, in their order. */
export const knownGroups = (model: ReadModel): readonly Group[] =>
  groupsInOrder({
    own: model.rows(TABLE_NAME.OwnGroups),
    places: model.rows(TABLE_NAME.GroupPlaces),
    archived: model.rows(TABLE_NAME.ArchivedGroups),
  });

/** Why nothing may be put into the group `fields` name; null: it may, or they name none. */
export const groupRefusal = (
  groups: readonly Group[],
  fields: GroupFields,
): ApplyRefusal | null => {
  if (groupKeyOf(fields) === null) return null;
  const group = groupOf(groups, fields);
  if (group === null) return refuse(REFUSAL_REASON.GroupNotFound);
  return group.isArchived ? refuse(REFUSAL_REASON.GroupArchived) : null;
};
