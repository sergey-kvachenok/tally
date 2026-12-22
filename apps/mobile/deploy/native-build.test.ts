import { describe, expect, it } from 'vitest';

import { findNativeBuild } from './native-build';

const ENV = {
  EAS_ENVIRONMENT: 'preview',
  NATIVE_BUILD_PROFILE: 'preview',
  NATIVE_BUILD_PLATFORM: 'android',
};
const RUNTIME = '03e0bd899eae129793fb1fb8372da90a6d2a0f45';

/** A build as `eas build:list --json` prints it, the fields nobody reads left out. */
const build = (fields: object = {}): object => ({
  id: 'b456fe00-0000-4000-8000-000000000000',
  status: 'FINISHED',
  platform: 'ANDROID',
  buildProfile: 'preview',
  runtime: { id: 'r', version: RUNTIME },
  expirationDate: '2027-01-05T12:36:16.428Z',
  ...fields,
});

const ask = (list: string, resolved = JSON.stringify({ runtimeVersion: RUNTIME })) => {
  const calls: (readonly string[])[] = [];
  const answer = () =>
    findNativeBuild({
      env: ENV,
      clock: () => new Date('2026-12-22T16:00:00.000Z'),
      runEas: (args) => {
        calls.push(args);
        return args[0] === 'env:exec' ? resolved : list;
      },
    });
  return { answer, calls };
};
const existingOf = (...builds: object[]) => ask(JSON.stringify(builds)).answer().existing;

describe('findNativeBuild', () => {
  it('asks for the builds of the runtime version resolved under the EAS environment', () => {
    const { answer, calls } = ask('[]');
    expect(answer()).toEqual({ runtimeVersion: RUNTIME, existing: null });
    expect(calls[0]?.slice(0, 2)).toEqual(['env:exec', 'preview']);
    expect(calls[1]?.join(' ')).toContain(
      `--platform android --build-profile preview --runtime-version ${RUNTIME}`,
    );
  });

  it.each(['FINISHED', 'IN_PROGRESS', 'IN_QUEUE', 'NEW'])('a build %s exists', (status) => {
    expect(existingOf(build({ status }))?.status).toBe(status);
  });

  it.each(['ERRORED', 'CANCELED', 'PENDING_CANCEL'])('a build %s does not', (status) => {
    expect(existingOf(build({ status }))).toBeNull();
  });

  it('a build whose file has expired does not, one without an expiry does', () => {
    expect(existingOf(build({ expirationDate: '2026-12-22T15:59:59.000Z' }))).toBeNull();
    expect(existingOf(build({ expirationDate: undefined }))).not.toBeNull();
  });

  it('finds the usable build behind a failed newer one', () => {
    expect(existingOf(build({ id: 'new', status: 'ERRORED' }), build({ id: 'old' }))?.id).toBe(
      'old',
    );
  });

  it.each([
    ['nothing', ''],
    ['text', 'Something went wrong'],
    ['an object', '{}'],
    ['an unknown status', JSON.stringify([build({ status: 'PAUSED' })])],
    ['a build of another version', JSON.stringify([build({ runtime: { version: 'other' } })])],
    ['a build of another platform', JSON.stringify([build({ platform: 'IOS' })])],
    ['a build of another profile', JSON.stringify([build({ buildProfile: 'development' })])],
  ])('refuses %s as the list of builds', (_, list) => {
    expect(ask(list).answer).toThrow('eas build:list answered');
  });

  it('refuses a missing runtime version and quotes nothing of the answer', () => {
    expect(ask('[]', '{"runtimeVersion":null}').answer).toThrow(/unexpected in: runtimeVersion$/);
    expect(ask('[]', 'secret-org').answer).toThrow(/answered no readable JSON$/);
  });

  it('lets a failed EAS command through', () => {
    const runEas = () => {
      throw new Error('eas exit 1');
    };
    expect(() => findNativeBuild({ env: ENV, clock: () => new Date(0), runEas })).toThrow(
      'eas exit 1',
    );
  });
});
