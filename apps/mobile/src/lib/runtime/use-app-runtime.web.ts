import { useEffect } from 'react';

import { parsePreviewParams } from '../preview/preview-params';
import { startPreview } from '../preview/start-preview';
import { loadWebFonts } from '../theme/web-fonts';
import { type AppRuntime, RUNTIME_READY } from './runtime-state';

// Web is only the screen preview target (decisions/platform.md): no SQLite, no session, no
// sync. The URL's scenario fills the store from a fixture before the first render (so a screen
// can open in a scenario's state); dispatch runs on a memory model.

startPreview(parsePreviewParams(window.location.search));

const PREVIEW_RUNTIME: AppRuntime = { state: RUNTIME_READY, retry: () => undefined };

/** Open /workout/<any id>?s=… to see the fixture workout; fonts load from the bundle. */
export const useAppRuntime = (): AppRuntime => {
  useEffect(() => {
    void loadWebFonts();
  }, []);
  return PREVIEW_RUNTIME;
};
