import { groupOf, nextGroupPlace } from '../../exercise/groups';
import { groupFieldsOf, groupKeyOf } from '../../model/group';
import { TABLE_NAME } from '../../model/row-change-tables';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { groupRefusal, knownGroups } from './known-groups';
import { applied, deleteRow, refuse, upsertRow } from './row-change-builders';

// The groups of the library (requirements 4.8, 4.9). None of these commands reads or writes an exercise.

/** «Новая группа»: it stands after every other one. It destroys nothing, so it has no inverse. */
export const applyCreateGroup: Applier<typeof COMMAND_KIND.CreateGroup> = (model, command) => {
  const { placeId, ...group } = command.payload;
  const { userId } = model;
  const fields = groupFieldsOf(group.id);
  if (groupOf(knownGroups(model), fields) !== null) return refuse(REFUSAL_REASON.GroupExists);
  const position = nextGroupPlace(model.rows(TABLE_NAME.GroupPlaces));
  return applied([
    upsertRow(TABLE_NAME.OwnGroups, { ...group, userId }, command),
    upsertRow(TABLE_NAME.GroupPlaces, { id: placeId, userId, ...fields, position }, command),
  ]);
};

/** «Переименовать группу». The requirements give it no «Отменить», so it has no inverse. */
export const applyRenameGroup: Applier<typeof COMMAND_KIND.RenameGroup> = (model, command) => {
  const { userId } = model;
  return (
    groupRefusal(knownGroups(model), groupFieldsOf(command.payload.id)) ??
    applied([upsertRow(TABLE_NAME.OwnGroups, { ...command.payload, userId }, command)])
  );
};

/** «Группу в архив»: its row says so, and nothing is written to its exercises. */
export const applyArchiveGroup: Applier<typeof COMMAND_KIND.ArchiveGroup> = (model, command) => {
  const { id, ...fields } = command.payload;
  const { userId } = model;
  return (
    groupRefusal(knownGroups(model), fields) ??
    applied([upsertRow(TABLE_NAME.ArchivedGroups, { id, userId, ...fields }, command)], {
      kind: COMMAND_KIND.UnarchiveGroup,
      payload: fields,
    })
  );
};

/** Out of the archive, with the exercises that are in it, at the place it had. */
export const applyUnarchiveGroup: Applier<typeof COMMAND_KIND.UnarchiveGroup> = (
  model,
  command,
) => {
  const fields = command.payload;
  if (groupOf(knownGroups(model), fields) === null) return refuse(REFUSAL_REASON.GroupNotFound);
  const key = groupKeyOf(fields);
  const row = model.rows(TABLE_NAME.ArchivedGroups).find((group) => groupKeyOf(group) === key);
  return row === undefined
    ? refuse(REFUSAL_REASON.GroupNotArchived)
    : applied([deleteRow(TABLE_NAME.ArchivedGroups, row.id, command)], {
        kind: COMMAND_KIND.ArchiveGroup,
        payload: { id: row.id, ...fields },
      });
};
