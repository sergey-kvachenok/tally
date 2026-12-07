import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { TEST_ID } from '@tally/shared/testing';

import { registerExerciseOptions } from '../library/exercise-option';
import { systemClock } from '../runtime/system-clock';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { newUuid } from '../store/new-uuid';
import { patchSync, projectInto } from '../store/store-writes';
import { setToastAccessory, TOAST_ACCESSORY, toastStore } from '../store/toast-store';
import { previewOptions } from './preview-catalog';
import { createPreviewDispatch } from './preview-dispatch';
import { previewSeed } from './preview-fixture';
import { createPreviewModel } from './preview-model';
import { PREVIEW_SCENARIO, type PreviewParams } from './preview-params';

/** The skip the "toast" scenario shows: a real SkipExercise and its reason chips. */
const skipSecondCard = (dispatch: ReturnType<typeof createPreviewDispatch>): void => {
  const cardId = appStore.getState().exercises[1]?.id;
  if (cardId === undefined) return;
  const result = dispatch({
    kind: COMMAND_KIND.SkipExercise,
    source: COMMAND_SOURCE.Ui,
    payload: ({ now }) => ({ workoutExerciseId: cardId, reason: null, skippedAt: now }),
  });
  if (result.ok) {
    const accessory = { kind: TOAST_ACCESSORY.SkipReason, workoutExerciseId: cardId, reason: null };
    setToastAccessory(toastStore, result.command.commandId, accessory);
  }
};

/** Web previews only: a memory model with the fixture, its dispatcher and the store filled. */
export const startPreview = (params: PreviewParams): void => {
  const model = createPreviewModel(previewSeed(params, systemClock().toISOString()), TEST_ID.User);
  const dispatch = createPreviewDispatch({
    model,
    store: appStore,
    toasts: toastStore,
    clock: systemClock,
    newId: newUuid,
    deviceId: TEST_ID.Device,
  });
  registerDispatcher(dispatch);
  registerExerciseOptions(previewOptions);
  projectInto(appStore, model);
  const offline = params.scenario === PREVIEW_SCENARIO.Offline;
  patchSync(appStore, { online: !offline, pendingNormal: offline ? 3 : 0 });
  if (params.scenario === PREVIEW_SCENARIO.Toast) skipSecondCard(dispatch);
};
