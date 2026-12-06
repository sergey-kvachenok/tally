import { defineConfig } from 'vitest/config';

// Pure modules only (theme tokens, env parsing). Component tests arrive with the UI kit slice.
// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
