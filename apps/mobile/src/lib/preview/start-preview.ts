import { createMemoryModel, TEST_ID } from '@tally/shared/testing';

import { appStore } from '../store/app-store';
import { projectInto } from '../store/store-writes';
import { previewSeed } from './preview-fixture';
import type { PreviewParams } from './preview-params';

/** Web previews only: the store filled from a memory model of the fixture. */
export const startPreview = (params: PreviewParams): void => {
  projectInto(appStore, createMemoryModel(previewSeed(params), TEST_ID.User));
};
