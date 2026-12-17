import { createMemoryModel, TEST_ID } from '@tally/shared/testing';

import type { AppState } from '../store/app-state';
import { appStore } from '../store/app-store';
import { projectInto } from '../store/store-writes';
import { previewSeed } from './preview-fixture';
import type { PreviewParams } from './preview-params';
import { PREVIEW_QUERY, previewStateAttribute } from './preview-query';

/** Writes the theme and mode the store holds onto the page root (the screenshot check). */
const showState = (root: HTMLElement, { settings }: AppState): void => {
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Theme), settings?.theme ?? '');
  root.setAttribute(previewStateAttribute(PREVIEW_QUERY.Mode), settings?.themeMode ?? '');
};

/**
 * Web previews only: the store filled from a memory model of the fixture; the page root keeps
 * showing which theme and mode the store holds.
 */
export const startPreview = (params: PreviewParams, root: HTMLElement): void => {
  projectInto(appStore, createMemoryModel(previewSeed(params), TEST_ID.User));
  showState(root, appStore.getState());
  appStore.subscribe((state) => {
    showState(root, state);
  });
};
