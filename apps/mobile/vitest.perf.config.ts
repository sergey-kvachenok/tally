import { defineConfig } from 'vitest/config';

import base from './vitest.config';

// Manual measurements (`pnpm --filter @tally/mobile perf`): wall-clock budgets of `*.perf.ts`,
// run on an idle machine after a slice. Never part of `pnpm test`, `pnpm check` or CI: the
// default config includes `*.test.ts(x)` only. Same config, its projects replaced by this one.

// eslint-disable-next-line no-restricted-exports -- vitest reads the default export
export default defineConfig({
  ...base,
  test: { name: 'perf', include: ['src/**/*.perf.ts'] },
});
