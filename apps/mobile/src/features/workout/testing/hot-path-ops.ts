import { UI_EVENT_KIND } from '@tally/shared/model';

import { createUiEventBuffer } from '@/lib/analytics/ui-event-log';
import type { LocalDb } from '@/lib/db/local-db';
import { type CountingDb, countingDb } from '@/lib/db/testing/counting-db';
import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';

import { ROW_FIELD } from '../actions/row-values';
import { createWorkoutFixture, type WorkoutFixture } from './workout-fixture';

// Tests only: the hot-path operations of the workout screen over a counting database, at a
// size of cards × sets, finished workouts of history and outbox rows (state-model.md).

export type HotPathSize = {
  readonly cards: number;
  readonly sets?: number;
  readonly history: number;
  readonly outbox: number;
  /** Count statements (false for timing: counting adds its own queries). */
  readonly counting?: boolean;
};

/** The base size: a loop over its cards or over one card's sets runs several statements. */
export const HOT_PATH_BASE = { cards: 5, sets: 5, history: 10, outbox: 0 } as const;

/** The largest size: a full gym session over a long history and a long-offline outbox. */
export const HOT_PATH_LARGE = { cards: 40, sets: 5, history: 1000, outbox: 30_000 } as const;

/** History covers the first cards only: building 40 × 1000 history rows is slow and adds nothing. */
const HISTORY_CARDS = 5;

export type HotPath = {
  readonly db: CountingDb | LocalDb;
  readonly f: WorkoutFixture;
  /** The operations by name; each runs one gesture as the screen does. */
  readonly ops: Readonly<Record<HotPathOp, () => unknown>>;
};

export const HOT_PATH_OPS = [
  'draft',
  'activate',
  'check',
  'checkLift',
  'edit',
  'tap',
  'tapFlush',
  'reorder',
  'remove',
] as const;
export type HotPathOp = (typeof HOT_PATH_OPS)[number];

/** Fills the outbox with sendable telemetry rows (the sender is offline). */
const fillOutbox = (db: LocalDb, rows: number) => {
  if (rows === 0) return;
  db.run(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
    INSERT INTO outbox (command_id, kind, priority, client_ts, envelope, touched)
    SELECT printf('filler-%06d', i), 'LogUiEvent', 'low', '2020-01-01T00:00:00.000Z', '{}', '[]' FROM n`,
    [rows],
  );
};

/** Whether the fixture's database counts statements. */
export const isCounting = (db: LocalDb): db is CountingDb => 'byOp' in db;

export const hotPath = (size: HotPathSize): HotPath => {
  const db = size.counting === false ? openMigratedNodeDb() : countingDb(openMigratedNodeDb());
  const f = createWorkoutFixture(
    { cards: size.cards, sets: size.sets ?? 5, history: size.history, historyCards: HISTORY_CARDS },
    db,
  );
  fillOutbox(db, size.outbox);
  const buffer = createUiEventBuffer({
    dispatch: f.h.dispatch,
    batch: (write) => {
      f.h.gesture(write);
    },
    now: () => '2030-01-01T00:00:00.000Z',
    timers: { set: () => null, clear: () => undefined },
  });
  const last = size.cards - 1;
  let n = 0;
  const ops: Record<HotPathOp, () => unknown> = {
    draft: () => f.actions.setValue(ROW_FIELD.Reps, 5 + (n++ % 5)),
    activate: () => f.actions.activate({ cardId: f.cardId(0), setId: f.setId(0, 1 + (n++ % 2)) }),
    check: () => f.actions.check(),
    checkLift: () => {
      f.actions.activate({ cardId: f.cardId(last), setId: f.setId(last, 0) });
      f.actions.setValue(ROW_FIELD.Reps, 8);
      return f.actions.check();
    },
    edit: () => {
      f.actions.activate({ cardId: f.cardId(0), setId: f.setId(0, 0) });
      f.actions.setValue(ROW_FIELD.Reps, 9);
      return f.actions.check();
    },
    tap: () => {
      buffer.log(UI_EVENT_KIND.Tap, 'workout', `b${String(n++)}`);
    },
    tapFlush: () => {
      buffer.flush();
    },
    reorder: () => f.actions.reorder([...f.h.store.getState().cardIds].reverse()),
    remove: () => f.actions.remove(f.cardId(last)),
  };
  // Warm-up: the first write of a table reads its columns once (the drafts table is the
  // only one the fixture has not written yet).
  f.actions.setValue(ROW_FIELD.Reps, 5);
  if (isCounting(db)) db.reset();
  return { db, f, ops };
};
