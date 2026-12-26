import { useEffect } from 'react';

import { parsePreviewParams } from '../preview/preview-params';
import { PREVIEW_DATABASE_OPENS } from '../preview/preview-query';
import { startPreview } from '../preview/start-preview';
import { loadWebFonts } from '../theme/web-fonts';
import { type AppRuntime, RUNTIME_READY, RUNTIME_STATUS } from './runtime-state';

// Web is only the screen preview target (decisions/platform.md): no SQLite; the
// dispatcher writes a model in memory. The URL's theme and mode fill the store from a fixture before the first render.

const params = parsePreviewParams(window.location.search);
startPreview(params, document.documentElement);

const PREVIEW_RUNTIME: AppRuntime = {
  state:
    params.database === PREVIEW_DATABASE_OPENS
      ? RUNTIME_READY
      : { status: RUNTIME_STATUS.Failed, refusal: params.database, detail: '' },
  retry: () => undefined,
};

/** Open any screen with the query of preview-query.ts; fonts load from the bundle. */
export const useAppRuntime = (): AppRuntime => {
  useEffect(() => {
    void loadWebFonts();
  }, []);
  return PREVIEW_RUNTIME;
};
