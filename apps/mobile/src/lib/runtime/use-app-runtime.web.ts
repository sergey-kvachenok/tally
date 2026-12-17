import { useEffect } from 'react';

import { parsePreviewParams } from '../preview/preview-params';
import { startPreview } from '../preview/start-preview';
import { loadWebFonts } from '../theme/web-fonts';
import { type AppRuntime, RUNTIME_READY } from './runtime-state';

// Web is only the screen preview target (decisions/platform.md): no SQLite, no session, no
// sync and no dispatcher. The URL's scenario fills the store from a fixture before the first
// render, so a screen opens in that scenario's state.

startPreview(parsePreviewParams(window.location.search));

const PREVIEW_RUNTIME: AppRuntime = { state: RUNTIME_READY, retry: () => undefined };

/** Open any screen with ?s=…&theme=…&mode=…; fonts load from the bundle. */
export const useAppRuntime = (): AppRuntime => {
  useEffect(() => {
    void loadWebFonts();
  }, []);
  return PREVIEW_RUNTIME;
};
