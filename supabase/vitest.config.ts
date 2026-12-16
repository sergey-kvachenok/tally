import { defineConfig } from 'vitest/config';

// Schema tests boot an embedded Postgres per file; they are slower than unit tests. The
// package may have no test file between schema steps: that is not a failure of `pnpm test`.
// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    passWithNoTests: true,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
