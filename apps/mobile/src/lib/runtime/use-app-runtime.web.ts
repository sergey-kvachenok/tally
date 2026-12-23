import { useEffect } from 'react';

import { parsePreviewParams } from '../preview/preview-params';
import { startPreview } from '../preview/start-preview';
import { loadWebFonts } from '../theme/web-fonts';
import { type AppRuntime, RUNTIME_READY } from './runtime-state';

// Web is only the screen preview target (decisions/platform.md): no SQLite and no session; the
// dispatcher writes a model in memory. The URL's theme and mode fill the store from a fixture before the first render.

startPreview(parsePreviewParams(window.location.search), document.documentElement);

const PREVIEW_RUNTIME: AppRuntime = { state: RUNTIME_READY, retry: () => undefined };

/** Open any screen with ?theme=…&mode=…; fonts load from the bundle. */
export const useAppRuntime = (): AppRuntime => {
  useEffect(() => {
    void loadWebFonts();
  }, []);
  return PREVIEW_RUNTIME;
};
