import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The project's Supabase configuration, read in one place: the PostgreSQL major version the hosted
// project runs (supabase/config.toml), which the embedded test database and the race database must
// run too, and the CLI version the deploy workflow pins, which a script run by hand uses too.

const CONFIG_FILE = fileURLToPath(new URL('../config.toml', import.meta.url));
const MAJOR_VERSION = /^major_version = (\d+)$/m;
const DEPLOY_WORKFLOW = fileURLToPath(
  new URL('../../.github/workflows/deploy-dev.yml', import.meta.url),
);
const CLI_VERSION = /uses: supabase\/setup-cli@\S+\s+with:\s+version: (\d+\.\d+\.\d+)\s/;

/** The `[db] major_version` of config.toml; a config without it stops the caller. */
export const projectMajorVersion = (): number => {
  const major = MAJOR_VERSION.exec(readFileSync(CONFIG_FILE, 'utf8'))?.[1];
  if (major === undefined) throw new Error(`${CONFIG_FILE} names no major_version`);
  return Number(major);
};

/** The Supabase CLI version deploy-dev.yml pins; a workflow that pins none stops the caller. */
export const supabaseCliVersion = (): string => {
  const version = CLI_VERSION.exec(readFileSync(DEPLOY_WORKFLOW, 'utf8'))?.[1];
  if (version === undefined) throw new Error(`${DEPLOY_WORKFLOW} pins no Supabase CLI version`);
  return version;
};
