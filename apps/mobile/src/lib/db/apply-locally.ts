import {
  applyCommand,
  type ApplyResult,
  type Clock,
  type Command,
  type ReadModel,
  REFUSAL_REASON,
  type RowChange,
} from '@tally/shared/commands';

import type { LocalDb } from './local-db';
import { touchedKey } from './touched-rows';
import { writeRowChanges } from './write-row-changes';

/**
 * The one local applier of dispatch and the Realtime handler: the shared pure applier over
 * the SQLite model, then its row changes (and `alongside`, e.g. the outbox insert) in one
 * transaction; `alongside` sees the changes. A refusal writes nothing. A change to a row in
 * `held` (touchedKey; rows the quarantine keeps) refuses the whole apply as written later.
 */
export const applyLocally = (
  db: LocalDb,
  model: ReadModel,
  command: Command,
  clock: Clock,
  alongside?: (changes: readonly RowChange[]) => void,
  held: ReadonlySet<string> = new Set(),
): ApplyResult => {
  const result = applyCommand(model, command, clock);
  if (!result.ok) return result;
  if (result.changes.some((change) => held.has(touchedKey(change)))) {
    return { ok: false, refusal: REFUSAL_REASON.WrittenLater };
  }
  db.transaction(() => {
    writeRowChanges(db, result.changes);
    alongside?.(result.changes);
  });
  return result;
};
