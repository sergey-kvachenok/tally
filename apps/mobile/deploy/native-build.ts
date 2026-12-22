import { z } from 'zod';

// Whether a deploy workflow has to make a native build: only when EAS has none, of this profile and
// platform, with the runtime version this commit resolves to. What EAS answers is refused unless it is
// fully understood, so a failed question is never taken for "no build" or for "a build exists". The
// answers hold account identifiers and the workflow logs are public: an error quotes none of them.

/** Every status EAS gives a build, and whether such a build is, or is still to be, installable. */
const IS_USABLE = {
  NEW: true,
  IN_QUEUE: true,
  IN_PROGRESS: true,
  FINISHED: true,
  PENDING_CANCEL: false,
  CANCELED: false,
  ERRORED: false,
} as const;
type BuildStatus = keyof typeof IS_USABLE;

/** The most `eas build:list` gives at once, newest first. */
const BUILDS_LIMIT = 50;

const targetSchema = z.object({
  EAS_ENVIRONMENT: z.string().min(1),
  NATIVE_BUILD_PROFILE: z.string().min(1),
  NATIVE_BUILD_PLATFORM: z.enum(['android', 'ios']),
});

const resolvedSchema = z.object({ runtimeVersion: z.string().min(1) });

/** The builds asked for; one of another platform, profile or version: EAS ignored a filter. */
const buildsSchema = (platform: string, profile: string, runtimeVersion: string) =>
  z.array(
    z.object({
      id: z.string().min(1),
      status: z.enum(Object.keys(IS_USABLE) as BuildStatus[]),
      // EAS CLI takes the platform in lower case and answers it in upper case.
      platform: z.literal(platform.toUpperCase()),
      buildProfile: z.literal(profile),
      runtime: z.object({ version: z.literal(runtimeVersion) }),
      /** When EAS deletes the installable file. */
      expirationDate: z.iso.datetime().nullish(),
    }),
  );

const parsed = <T>(schema: z.ZodType<T>, text: string, source: string): T => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(`${source} answered no readable JSON`);
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields = result.error.issues.map((issue) => issue.path.join('.') || 'the whole answer');
  throw new Error(`${source} answered something unexpected in: ${fields.join(', ')}`);
};

export type NativeBuildQuestion = {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Runs EAS CLI in the app's folder and answers its stdout; throws when it fails. */
  readonly runEas: (args: readonly string[]) => string;
  readonly clock: () => Date;
};

export type NativeBuildAnswer = {
  readonly runtimeVersion: string;
  /** The newest build an update of this runtime version reaches; null: one has to be made. */
  readonly existing: { readonly id: string; readonly status: BuildStatus } | null;
};

export function findNativeBuild({ env, runEas, clock }: NativeBuildQuestion): NativeBuildAnswer {
  const target = targetSchema.safeParse(env);
  if (!target.success) {
    throw new Error(`set ${target.error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
  }
  const { EAS_ENVIRONMENT, NATIVE_BUILD_PROFILE, NATIVE_BUILD_PLATFORM } = target.data;

  // The command `eas update` and `eas build` run themselves, under the EAS environment they load: the
  // app config reads it, and the fingerprint covers the app config.
  const resolve = `npx --no expo-updates runtimeversion:resolve --platform ${NATIVE_BUILD_PLATFORM}`;
  const { runtimeVersion } = parsed(
    resolvedSchema,
    runEas(['env:exec', EAS_ENVIRONMENT, resolve, '--non-interactive']),
    'expo-updates runtimeversion:resolve',
  );

  const builds = parsed(
    buildsSchema(NATIVE_BUILD_PLATFORM, NATIVE_BUILD_PROFILE, runtimeVersion),
    runEas([
      'build:list',
      ...['--platform', NATIVE_BUILD_PLATFORM],
      ...['--build-profile', NATIVE_BUILD_PROFILE],
      ...['--runtime-version', runtimeVersion],
      ...['--limit', String(BUILDS_LIMIT)],
      ...['--json', '--non-interactive'],
    ]),
    'eas build:list',
  );
  const now = clock().getTime();
  const isKept = (expirationDate: string | null | undefined): boolean =>
    typeof expirationDate !== 'string' || Date.parse(expirationDate) > now;
  const existing = builds.find(
    ({ status, expirationDate }) => IS_USABLE[status] && isKept(expirationDate),
  );
  return {
    runtimeVersion,
    existing: existing === undefined ? null : { id: existing.id, status: existing.status },
  };
}
