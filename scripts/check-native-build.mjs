// pnpm native:check — for the deploy workflows: whether EAS already has a native build that updates of
// this commit reach, as the step output `needed` (true: build one). The question and its answers:
// apps/mobile/deploy/native-build.ts, loaded through Vite's module runner like the generators. Needs
// EAS CLI logged in, and in the environment EAS_ENVIRONMENT, NATIVE_BUILD_PROFILE,
// NATIVE_BUILD_PLATFORM and what app.config.ts reads. It starts no build. What EAS CLI
// prints can name the account and the workflow logs are public: its stdout is never shown, its stderr
// only outside GitHub Actions.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '../apps/mobile');
const RUN_TIMEOUT_MS = 180_000;
const SHORT_ID_LENGTH = 8;
const EAS_STDERR = process.env.GITHUB_ACTIONS ? 'ignore' : 'inherit';

const runEas = (args) => {
  const run = spawnSync('eas', args, {
    cwd: MOBILE,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', EAS_STDERR],
    timeout: RUN_TIMEOUT_MS,
  });
  if (run.error || run.status !== 0) {
    const reason = run.error?.code ?? `exit ${String(run.status)}`;
    throw new Error(`eas ${args[0]} failed (${reason}); run pnpm native:check locally to see more`);
  }
  return run.stdout;
};

const { module } = await runnerImport(join(MOBILE, 'deploy/native-build.ts'), {
  configFile: false,
  logLevel: 'error',
});
try {
  const { runtimeVersion, existing } = module.findNativeBuild({
    env: process.env,
    runEas,
    clock: () => new Date(),
  });
  const found =
    existing === null
      ? 'no usable build, one is needed'
      : `build ${existing.id.slice(0, SHORT_ID_LENGTH)} exists (${existing.status})`;
  process.stdout.write(`native:check — runtime version ${runtimeVersion}: ${found}\n`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `needed=${String(existing === null)}\n`);
  }
} catch (error) {
  process.stderr.write(`native:check — FAILED: ${error.message}\n`);
  process.exit(1);
}
