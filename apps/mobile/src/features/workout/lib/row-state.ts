import { SET_STATUS, type WorkoutSet } from '@tally/shared/model';

/** The four looks of a row (requirements "Строка подхода"). */
export const ROW_STATE = {
  Pending: 'pending',
  Active: 'active',
  Done: 'done',
  NotDone: 'not_done',
} as const;
export type RowState = (typeof ROW_STATE)[keyof typeof ROW_STATE];

export const rowStateOf = (set: WorkoutSet, active: boolean): RowState => {
  if (active) return ROW_STATE.Active;
  if (set.status === SET_STATUS.Done) return ROW_STATE.Done;
  return set.status === SET_STATUS.NotDone ? ROW_STATE.NotDone : ROW_STATE.Pending;
};
