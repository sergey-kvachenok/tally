// Workout and set constants. Values mirror the check constraints of 0007 / 0008.

export const SET_TYPE = { Work: 'work', Warmup: 'warmup', Drop: 'drop' } as const;
export type SetType = (typeof SET_TYPE)[keyof typeof SET_TYPE];

export const SET_TYPE_SOURCE = { Auto: 'auto', Manual: 'manual', Template: 'template' } as const;
export type SetTypeSource = (typeof SET_TYPE_SOURCE)[keyof typeof SET_TYPE_SOURCE];

export const SET_STATUS = { Pending: 'pending', Done: 'done', NotDone: 'not_done' } as const;
export type SetStatus = (typeof SET_STATUS)[keyof typeof SET_STATUS];

export const WORKOUT_EXERCISE_STATUS = {
  Pending: 'pending',
  Done: 'done',
  Skipped: 'skipped',
} as const;
export type WorkoutExerciseStatus =
  (typeof WORKOUT_EXERCISE_STATUS)[keyof typeof WORKOUT_EXERCISE_STATUS];

export const SKIP_REASON = { Busy: 'busy', Pain: 'pain', NoTime: 'no_time' } as const;
export type SkipReason = (typeof SKIP_REASON)[keyof typeof SKIP_REASON];

/** Who reordered the cards: the drag handle, or the move on a card's first "✓". */
export const REORDER_SOURCE = { Manual: 'manual', Auto: 'auto' } as const;
export type ReorderSource = (typeof REORDER_SOURCE)[keyof typeof REORDER_SOURCE];

export const FINISH_KIND = { Manual: 'manual', Auto: 'auto' } as const;
export type FinishKind = (typeof FINISH_KIND)[keyof typeof FINISH_KIND];

/** How "Undo" of "Start new" brings the old workout back: reopen it, or make it again. */
export const REPLACED_UNDO = { Reopen: 'reopen', Restore: 'restore' } as const;
export type ReplacedUndo = (typeof REPLACED_UNDO)[keyof typeof REPLACED_UNDO];

/** RPE 1..10 in steps of 0.5; "to failure" = 10. */
export const RPE_MIN = 1;
export const RPE_MAX = 10;
export const RPE_STEP = 0.5;

/** A deleted workout stays in the trash this long (SQL purge_trash uses the same number). */
export const TRASH_RETENTION_DAYS = 30;
/** Auto-finish: this long without a set and without a pause. */
export const WORKOUT_AUTO_FINISH_HOURS = 2;
/** Body weight counts for bodyweight statistics only when logged within this window. */
export const BODY_WEIGHT_WINDOW_DAYS = 14;

/** A timed set past its target signals every this many seconds (user_settings default). */
export const DEFAULT_OVERTIME_SIGNAL_SEC = 10;

/** Rest between sets when nothing else says (user_settings.default_rest_sec default, 0001). */
export const DEFAULT_REST_SEC = 90;
