import {
  applyCommand,
  type ApplyResult,
  type ApplySuccess,
  type Clock,
  type Command,
  type ReadModel,
} from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { writeRowChanges } from './write-row-changes';

/**
 * The local applier of dispatch: the shared pure applier over the SQLite model, then its row
 * changes and `alongside` (the outbox insert, given the applied result) in one transaction. A
 * refusal writes nothing.
 */
export const applyLocally = (
  db: LocalDb,
  model: ReadModel,
  command: Command,
  clock: Clock,
  alongside?: (applied: ApplySuccess) => void,
): ApplyResult => {
  const result = applyCommand(model, command, clock);
  if (!result.ok) return result;
  db.transaction(() => {
    writeRowChanges(db, result.changes);
    alongside?.(result);
  });
  return result;
};
