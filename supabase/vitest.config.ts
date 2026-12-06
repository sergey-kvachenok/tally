import { defineConfig } from 'vitest/config';

// Schema tests boot an embedded Postgres per file; they are slower than unit tests.
// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
