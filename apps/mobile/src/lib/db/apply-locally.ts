import {
  applyCommand,
  type ApplyResult,
  type Clock,
  type Command,
  type ReadModel,
  type RowChange,
} from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { writeRowChanges } from './write-row-changes';

/**
 * The one local applier of dispatch and the Realtime handler: the shared pure applier over
 * the SQLite model, then its row changes (and `alongside`, e.g. the outbox insert) in one
 * transaction; `alongside` sees the changes. A refusal writes nothing.
 */
export const applyLocally = (
  db: LocalDb,
  model: ReadModel,
  command: Command,
  clock: Clock,
  alongside?: (changes: readonly RowChange[]) => void,
): ApplyResult => {
  const result = applyCommand(model, command, clock);
  if (!result.ok) return result;
  db.transaction(() => {
    writeRowChanges(db, result.changes);
    alongside?.(result.changes);
  });
  return result;
};
