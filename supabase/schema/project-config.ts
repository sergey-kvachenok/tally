import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The project's Supabase configuration (supabase/config.toml), read in one place: the PostgreSQL
// major version the hosted project runs, which the embedded test database and the race database
// must run too.

const CONFIG_FILE = fileURLToPath(new URL('../config.toml', import.meta.url));
const MAJOR_VERSION = /^major_version = (\d+)$/m;

/** The `[db] major_version` of config.toml; a config without it stops the caller. */
export const projectMajorVersion = (): number => {
  const major = MAJOR_VERSION.exec(readFileSync(CONFIG_FILE, 'utf8'))?.[1];
  if (major === undefined) throw new Error(`${CONFIG_FILE} names no major_version`);
  return Number(major);
};
