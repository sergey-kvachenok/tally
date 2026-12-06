import { index, ownedImmutableTable, ownedTable } from './ddl';

// Program mirror (0006): programs, positions, periods, rounds, round items.
export const PROGRAM_TABLES: readonly string[] = [
  ownedTable(
    'programs',
    `  name TEXT NOT NULL,
  note TEXT,
  archived_at TEXT`,
  ),
  ownedTable(
    'program_positions',
    `  program_id TEXT NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  template_id TEXT NOT NULL REFERENCES templates (id),
  position INTEGER NOT NULL,
  preferred_weekday INTEGER,
  removed_at TEXT`,
  ),
  ownedTable(
    'program_periods',
    `  program_id TEXT NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT`,
  ),
  ownedImmutableTable(
    'program_rounds',
    `  period_id TEXT NOT NULL REFERENCES program_periods (id) ON DELETE CASCADE,
  round_no INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  UNIQUE (period_id, round_no)`,
  ),
  ownedTable(
    'program_round_items',
    `  round_id TEXT NOT NULL REFERENCES program_rounds (id) ON DELETE CASCADE,
  position_id TEXT NOT NULL REFERENCES program_positions (id),
  status TEXT NOT NULL DEFAULT 'pending',
  workout_id TEXT,
  skipped_at TEXT,
  UNIQUE (round_id, position_id)`,
  ),
  index('program_positions_program_idx', 'program_positions', 'program_id, position'),
];
