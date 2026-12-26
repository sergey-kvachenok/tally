import { catalogSeedSchema } from '@tally/shared/model';
import { createMemoryModel } from '@tally/shared/testing';

import { SHIPPED_CATALOG, shippedCatalogView } from '../db/shipped-catalog';
import { systemClock } from '../runtime/system-clock';
import type { AppState } from '../store/app-state';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { registerHistory } from '../store/history-reader';
import { showCatalog, shownCatalogStore } from '../store/shown-catalog-store';
import { toastStore } from '../store/toast-store';
import { projectInto } from '../store/store-writes';
import { createPreviewDispatcher } from './preview-dispatcher';
import { previewSeed } from './preview-fixture';
import type { PreviewParams } from './preview-params';
import { PREVIEW_QUERY, PREVIEW_WORKOUT, previewStateAttribute } from './preview-query';

/** Writes onto the page root what the preview shows: of the store, and whether its database opens (the screenshot check). */
const showState = (root: HTMLElement, state: AppState, params: PreviewParams): void => {
  const { settings } = state;
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Theme), settings?.theme ?? '');
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Mode), settings?.themeMode ?? '');
  root.setAttribute(
    previewStateAttribute(PREVIEW_QUERY.Workout),
    state.runningWorkout === null ? PREVIEW_WORKOUT.None : params.workout,
  );
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Database), params.database);
};

/**
 * Web previews only: the store filled from a memory model of the fixture, the catalog from the copy
 * the app ships with, and a dispatcher over that model; the page root keeps showing what the store holds of the URL's choice.
 */
export const startPreview = (params: PreviewParams, root: HTMLElement): void => {
  const model = createMemoryModel(
    previewSeed(params, systemClock()),
    catalogSeedSchema.parse(SHIPPED_CATALOG),
  );
  projectInto(appStore, model);
  registerDispatcher(createPreviewDispatcher(model, appStore, toastStore));
  registerHistory(model);
  showCatalog(shownCatalogStore, shippedCatalogView());
  showState(root, appStore.getState(), params);
  appStore.subscribe((state) => {
    showState(root, state, params);
  });
};
