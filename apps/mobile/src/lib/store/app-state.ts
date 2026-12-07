import type { LocalizedName } from '@tally/shared/i18n';
import type {
  Note,
  UserExercise,
  UserSettings,
  Workout,
  WorkoutDraft,
  WorkoutExercise,
  WorkoutSet,
} from '@tally/shared/model';

// What screens read: the active workout normalized by entity (cards and sets by id, ordered id
// lists, notes, the active-row draft), the settings, per card exercise its library row, name
// and last time's sets, and the sync status. Written only by dispatch and sync (store-writes.ts):
// a command patches exactly the rows it touched; a full projection happens only when a workout
// opens and after a discard of the quarantine (decisions/workout-screen.md, state-model.md).

export type SyncStatus = {
  readonly online: boolean;
  /** Unconfirmed normal-priority commands; keeps the offline indicator on. */
  readonly pendingNormal: number;
  readonly lastPullAt: string | null;
  /** Commands a rule refusal holds on the phone until the user retries or discards them. */
  readonly quarantined: number;
  /** The command the queue waits on failed SAVE_RETRY_ALERT_ATTEMPTS sends or more. */
  readonly retrying: boolean;
  /** The stored user's session is gone: sync stopped, the data stays on the phone. */
  readonly signedOut: boolean;
};

/** A card's exercise as the feed needs it: library row (live), name, last time's done sets. */
export type ExerciseInfo = {
  /** The live library row (a merged row is followed to the row it was merged into). */
  readonly exercise: UserExercise;
  readonly name: LocalizedName | null;
  /** The live id and the ids merged into it: whose history counts as "last time". */
  readonly aliases: readonly string[];
  /** Done sets of the last finished workout with this exercise; read once per workout, again when history or aliases change. */
  readonly previousSets: readonly WorkoutSet[];
};

export type WorkoutProjection = {
  readonly workout: Workout | null;
  readonly cardsById: Readonly<Record<string, WorkoutExercise>>;
  /** Card ids by position. */
  readonly cardIds: readonly string[];
  readonly setsById: Readonly<Record<string, WorkoutSet>>;
  /** Set ids per card id, by setNo. */
  readonly setIdsByCard: Readonly<Record<string, readonly string[]>>;
  readonly notesById: Readonly<Record<string, Note>>;
  /** The active row and its typed values (phone-only; survives a restart). */
  readonly draft: WorkoutDraft | null;
  readonly settings: UserSettings | null;
  /** Per exercise id of a card. */
  readonly exerciseInfo: Readonly<Record<string, ExerciseInfo>>;
};

export type AppState = WorkoutProjection & { readonly sync: SyncStatus };

export const EMPTY_PROJECTION: WorkoutProjection = {
  workout: null,
  cardsById: {},
  cardIds: [],
  setsById: {},
  setIdsByCard: {},
  notesById: {},
  draft: null,
  settings: null,
  exerciseInfo: {},
};

export const INITIAL_APP_STATE: AppState = {
  ...EMPTY_PROJECTION,
  sync: {
    online: false,
    pendingNormal: 0,
    lastPullAt: null,
    quarantined: 0,
    retrying: false,
    signedOut: false,
  },
};
