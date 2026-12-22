import { APP_ENV, readEnv } from '../../apps/mobile/src/config/env';
import { CheckError } from './check-error';

// Which project the live check (write-path-check.ts) may touch: the dev project, or a local stack
// when asked for by name. It makes accounts and injects a failure, so anything else is refused
// before the first call. A refusal names the variable, never its value.

export type LiveTarget = {
  readonly url: string;
  readonly anonKey: string;
  /** The hosted project the SQL runs on; null: the local stack. */
  readonly projectRef: string | null;
};

type Env = Readonly<Record<string, string | undefined>>;

const PROJECT_REF = /^[a-z]{20}$/;
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]']);

const refuse = (reason: string): never => {
  throw new CheckError(`refused: ${reason}`);
};

const devProjectRef = (env: Env, url: URL): string => {
  const ref = env.SUPABASE_PROJECT_REF_DEV ?? '';
  if (!PROJECT_REF.test(ref)) return refuse('SUPABASE_PROJECT_REF_DEV holds no project ref');
  if (ref === env.SUPABASE_PROJECT_REF_PROD) {
    return refuse('SUPABASE_PROJECT_REF_DEV and SUPABASE_PROJECT_REF_PROD name one project');
  }
  if (url.origin !== `https://${ref}.supabase.co`) {
    return refuse('EXPO_PUBLIC_SUPABASE_URL is not the project of SUPABASE_PROJECT_REF_DEV');
  }
  // Without it the CLI falls back to whatever login this machine stores.
  if ((env.SUPABASE_ACCESS_TOKEN ?? '') === '') return refuse('SUPABASE_ACCESS_TOKEN is not set');
  return ref;
};

const appVariables = (env: Env): ReturnType<typeof readEnv> => {
  try {
    return readEnv(env);
  } catch {
    return refuse('an EXPO_PUBLIC_* variable of the app is missing or malformed');
  }
};

/** The target the environment names: the app's own variables, held to the dev project's ref. */
export const resolveLiveTarget = (env: Env, isLocal: boolean): LiveTarget => {
  const app = appVariables(env);
  if (app.EXPO_PUBLIC_ENV !== APP_ENV.Dev) return refuse('EXPO_PUBLIC_ENV is not dev');
  const url = new URL(app.EXPO_PUBLIC_SUPABASE_URL);
  const target = { url: url.origin, anonKey: app.EXPO_PUBLIC_SUPABASE_ANON_KEY };
  if (!isLocal) return { ...target, projectRef: devProjectRef(env, url) };
  return LOOPBACK_HOSTS.has(url.hostname)
    ? { ...target, projectRef: null }
    : refuse('EXPO_PUBLIC_SUPABASE_URL is not a local stack');
};
