import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Pure modules, the store over node:sqlite and the workout gestures; no React Native runtime.
// `@/` resolves like the app's tsconfig path.
// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
