import {
  applyCommand,
  type ApplyResult,
  type Clock,
  type Command,
  type ReadModel,
} from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { writeRowChanges } from './write-row-changes';

/**
 * The local applier of dispatch: the shared pure applier over the SQLite model, then its row changes in
 * one transaction. A refusal writes nothing.
 */
export const applyLocally = (
  db: LocalDb,
  model: ReadModel,
  command: Command,
  clock: Clock,
): ApplyResult => {
  const result = applyCommand(model, command);
  if (result.ok) writeRowChanges(db, result.changes, clock().toISOString());
  return result;
};
