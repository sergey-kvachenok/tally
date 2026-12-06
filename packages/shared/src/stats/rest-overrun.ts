// Rest overrun of a set: how much longer the actual rest was than planned. Postgres computes
// sets.rest_overrun_sec as a generated column with the same rule (0008); SQLite stores what
// the applier writes.

export const restOverrunSec = (
  plannedRestSec: number | null,
  actualRestSec: number | null,
): number => Math.max((actualRestSec ?? 0) - (plannedRestSec ?? 0), 0);
