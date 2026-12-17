import { TEST_ID } from '@tally/shared/testing';

import { appStore } from '../store/app-store';
import { patchSync, projectInto } from '../store/store-writes';
import { previewSeed } from './preview-fixture';
import { createPreviewModel } from './preview-model';
import type { PreviewParams } from './preview-params';
import { PREVIEW_SCENARIO } from './preview-scenario';

/** Web previews only: the store filled from a memory model of the fixture and the sync state. */
export const startPreview = (params: PreviewParams): void => {
  projectInto(appStore, createPreviewModel(previewSeed(params), TEST_ID.User));
  const offline = params.scenario === PREVIEW_SCENARIO.Offline;
  const unsaved = params.scenario === PREVIEW_SCENARIO.Unsaved;
  patchSync(appStore, {
    online: !offline,
    pendingNormal: offline ? 3 : 0,
    quarantined: unsaved ? 2 : 0,
  });
};
