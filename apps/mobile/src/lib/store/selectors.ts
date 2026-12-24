import { WAIT_REASON, type WaitReason } from '@tally/shared/i18n';

import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
/**
 * The waiting changes that could not be sent, 0 while a sending has not failed; a refused one is
 * not among them (decisions/offline.md, "Queue").
 */
export const selectUnsent = ({ sync }: AppState) => (sync.isStalled ? sync.pending : 0);
export const selectRefused = ({ sync }: AppState) => sync.refused;
/** What keeps the phone from reaching the server, as far as it knows; null when nothing does. */
export const selectUnreachable = ({ sync }: AppState): Exclude<WaitReason, 'refusal'> | null => {
  if (!sync.isOnline) return WAIT_REASON.Network;
  return sync.isSessionLost ? WAIT_REASON.Session : null;
};
/** What the waiting changes wait for; a server that does not answer counts as no network. */
export const selectWaitReason = (state: AppState): WaitReason =>
  selectUnreachable(state) ?? (state.sync.refused > 0 ? WAIT_REASON.Refusal : WAIT_REASON.Network);
/** The user's own exercises by id. */
export const selectOwnExercises = (state: AppState) => state.exercises;
/** The user's edits of catalog exercises, by the id of their row. */
export const selectCatalogEdits = (state: AppState) => state.exerciseEdits;
/** The catalog exercises in the archive, by the id of the row that says so. */
export const selectArchived = (state: AppState) => state.archivedExercises;
export const selectLocale = (state: AppState) => state.settings?.locale;
