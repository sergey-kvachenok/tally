// pnpm db:live [--local] — the write path checked by hand on the deployed dev project, or on a local
// Supabase stack with --local, with two fresh accounts it removes again. What it checks:
// supabase/live/write-path-check.ts, loaded through Vite's module runner like the generators. What it
// needs in the environment, and that nothing but the dev project is accepted:
// supabase/live/live-target.ts and docs/setup.md, "After the first deployment".
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const CHECK = join(dirname(fileURLToPath(import.meta.url)), '../supabase/live/write-path-check.ts');

const args = process.argv.slice(2).filter((arg) => arg !== '--');
if (args.some((arg) => arg !== '--local')) {
  process.stderr.write('usage: pnpm db:live [--local]\n');
  process.exit(2);
}

// A stop is asked for, not taken: the run ends at its next call and still cleans up.
let isStopped = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    isStopped = true;
  });
}

const { module } = await runnerImport(CHECK, { configFile: false, logLevel: 'error' });
const isOk = await module.runLiveCheck({
  env: process.env,
  isLocal: args.length > 0,
  print: (line) => process.stdout.write(`${line}\n`),
  isStopped: () => isStopped,
  now: Date.now,
  runId: randomUUID(),
});
process.stdout.write(isOk ? 'db:live — ok\n' : 'db:live — FAILED\n');
process.exit(isOk ? 0 : 1);
