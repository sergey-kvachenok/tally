import type {
  UserSettings,
  Workout,
  WorkoutDraft,
  WorkoutExercise,
  WorkoutSet,
} from '@tally/shared/model';

// What screens read: the projection of the SQLite mirror they need right now (the active
// workout, its cards and sets, its active-row draft, the settings) and the sync status. Written only by dispatch
// and sync (store-writes.ts).

export type SyncStatus = {
  readonly online: boolean;
  /** Unconfirmed normal-priority commands; keeps the offline indicator on. */
  readonly pendingNormal: number;
  /** Unconfirmed telemetry; never shows the indicator. */
  readonly pendingLow: number;
  readonly lastPullAt: string | null;
};

export type WorkoutProjection = {
  readonly workout: Workout | null;
  readonly exercises: readonly WorkoutExercise[];
  /** Sets per card id, ordered by setNo. */
  readonly setsByCard: Readonly<Record<string, readonly WorkoutSet[]>>;
  /** The active row and its typed values (phone-only; survives a restart). */
  readonly draft: WorkoutDraft | null;
  readonly settings: UserSettings | null;
};

export type AppState = WorkoutProjection & { readonly sync: SyncStatus };

export const EMPTY_PROJECTION: WorkoutProjection = {
  workout: null,
  exercises: [],
  setsByCard: {},
  draft: null,
  settings: null,
};

export const INITIAL_APP_STATE: AppState = {
  ...EMPTY_PROJECTION,
  sync: { online: false, pendingNormal: 0, pendingLow: 0, lastPullAt: null },
};
