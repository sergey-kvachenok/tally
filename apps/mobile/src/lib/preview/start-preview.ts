import { catalogSeedSchema } from '@tally/shared/model';
import { createMemoryModel, TEST_ID } from '@tally/shared/testing';

import { SHIPPED_CATALOG, shippedCatalogView } from '../db/shipped-catalog';
import { systemClock } from '../runtime/system-clock';
import type { AppState } from '../store/app-state';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { showCatalog, shownCatalogStore } from '../store/shown-catalog-store';
import { toastStore } from '../store/toast-store';
import { patchSync, projectInto } from '../store/store-writes';
import { createPreviewDispatcher } from './preview-dispatcher';
import { PREVIEW_SYNC_STATUS, previewSeed } from './preview-fixture';
import type { PreviewParams } from './preview-params';
import {
  PREVIEW_QUERY,
  PREVIEW_SYNC,
  PREVIEW_WORKOUT,
  type PreviewSync,
  previewStateAttribute,
} from './preview-query';

const syncShown = ({ sync }: AppState): PreviewSync => {
  if (sync.refused === 0) return PREVIEW_SYNC.Sent;
  return sync.isOnline ? PREVIEW_SYNC.Refused : PREVIEW_SYNC.RefusedOffline;
};

/** Writes the theme, the mode, the state of the sync and the workout the store holds onto the page root (the screenshot check). */
const showState = (root: HTMLElement, state: AppState, params: PreviewParams): void => {
  const { settings } = state;
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Theme), settings?.theme ?? '');
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Mode), settings?.themeMode ?? '');
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Sync), syncShown(state));
  root.setAttribute(
    previewStateAttribute(PREVIEW_QUERY.Workout),
    Object.keys(state.workouts).length === 0 ? PREVIEW_WORKOUT.None : params.workout,
  );
};

/**
 * Web previews only: the store filled from a memory model of the fixture, the catalog from the copy
 * the app ships with, and a dispatcher over that model; the page root keeps showing what the store holds of the URL's choice.
 */
export const startPreview = (params: PreviewParams, root: HTMLElement): void => {
  const model = createMemoryModel(
    previewSeed(params, systemClock()),
    TEST_ID.User,
    catalogSeedSchema.parse(SHIPPED_CATALOG),
  );
  projectInto(appStore, model);
  registerDispatcher(createPreviewDispatcher(model, appStore, toastStore));
  patchSync(appStore, PREVIEW_SYNC_STATUS[params.sync]);
  showCatalog(shownCatalogStore, shippedCatalogView());
  showState(root, appStore.getState(), params);
  appStore.subscribe((state) => {
    showState(root, state, params);
  });
};
