import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Two projects: `unit` (pure modules, the store over node:sqlite, the gestures) and `render`
// (components rendered by react-native-web in a jsdom window made by
// src/testing/render-setup.ts, expo modules mocked there; node environment so node:sqlite
// stays available): render counts, leaks and screen behaviour (state-model.md). Wall-clock
// budgets (`*.perf.ts`) run only by hand: vitest.perf.config.ts.
const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      {
        extends: true,
        resolve: { alias: { ...alias, 'react-native': 'react-native-web' } },
        test: {
          name: 'render',
          include: ['src/**/*.test.tsx'],
          setupFiles: ['src/testing/render-setup.ts'],
        },
      },
    ],
  },
});
