import type { ErrorEvent } from '@sentry/react-native';

import { ERROR_KIND } from './constants';

// What of an event of Sentry leaves the phone (decisions/local-data.md, "Errors"): what failed, the stack
// and the versions. The fields are named here one by one, so what the SDK adds by itself (the user, the
// device, the touches, the lines of the log) never goes, a later version's additions included.

/** The tags of a report: its kind and what failed. */
export const REPORT_TAG = { Kind: 'kind', Operation: 'operation' } as const;

type Fields = Readonly<Record<string, unknown>>;

/** The versions of the app and of the system, by the context that holds them. */
const VERSIONS: Readonly<Record<string, readonly string[]>> = {
  app: ['app_version', 'app_build'],
  os: ['name', 'version'],
  react_native_context: ['react_native_version', 'expo_sdk_version', 'hermes_version'],
  ota_updates: ['update_id', 'runtime_version', 'channel'],
};

const picked = (from: Fields | undefined, names: readonly string[]): Fields =>
  Object.fromEntries(names.flatMap((name) => (from?.[name] == null ? [] : [[name, from[name]]])));

/** What the protocol needs of an event besides what is said here. */
const PROTOCOL = [
  'event_id',
  'timestamp',
  'type',
  'platform',
  'level',
  'release',
  'dist',
  'environment',
  'sdk',
  'debug_meta',
] as const;

/** The event without its message, which may name an exercise: the type and the stack say what broke. */
export const reportEventOf = (event: ErrorEvent): ErrorEvent => {
  const { tags = {}, exception, contexts } = event;
  const versions = Object.entries(VERSIONS).map(
    ([name, fields]) => [name, picked(contexts?.[name], fields)] as const,
  );
  return {
    ...(picked(event as unknown as Fields, PROTOCOL) as Partial<ErrorEvent>),
    type: undefined,
    tags: { [REPORT_TAG.Kind]: ERROR_KIND.Crash, ...picked(tags, Object.values(REPORT_TAG)) },
    contexts: Object.fromEntries(versions),
    exception: {
      values: (exception?.values ?? []).map(({ type, stacktrace, mechanism }) => ({
        ...(type === undefined ? {} : { type }),
        ...(stacktrace === undefined ? {} : { stacktrace }),
        ...(mechanism === undefined
          ? {}
          : { mechanism: { type: mechanism.type, handled: mechanism.handled ?? true } }),
      })),
    },
  };
};
