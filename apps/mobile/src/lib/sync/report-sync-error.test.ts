import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startErrorReporting } from '../errors/error-reporting';
import { attachRemoteSink, identifyUser } from '../errors/error-sink';
import { appSyncErrorReporter, SYNC_ERROR_KIND } from './report-sync-error';

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
  setUser: vi.fn(),
  wrap: vi.fn(),
}));
vi.mock('@sentry/react-native', () => sentry);
vi.mock('expo-updates', () => ({ runtimeVersion: 'runtime-1' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { appEnv: 'dev' } } } }));

const DSN = 'https://public@o1.ingest.sentry.io/2';

describe('reportSyncError through the error sink', () => {
  const logged = vi.fn();
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(logged);
  });
  afterEach(() => {
    attachRemoteSink(null);
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('stays silent towards Sentry without a DSN', () => {
    expect(startErrorReporting({ kind: 'off' })).toBe(false);
    appSyncErrorReporter(SYNC_ERROR_KIND.LocalApply, 'apply threw');
    identifyUser('user-1');
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    expect(sentry.setUser).not.toHaveBeenCalled();
  });

  it('does not start on a malformed DSN and says so in the log', () => {
    expect(startErrorReporting({ kind: 'invalid', detail: 'EXPO_PUBLIC_SENTRY_DSN: bad' })).toBe(
      false,
    );
    expect(sentry.init).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('error_reporting'));
  });

  it('sends a failure tagged with its kind once a DSN is set', () => {
    expect(startErrorReporting({ kind: 'on', dsn: DSN })).toBe(true);
    expect(sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: DSN,
        environment: 'dev',
        release: 'runtime-1',
        dist: 'runtime-1',
        sendDefaultPii: false,
        tracesSampleRate: 0.1,
        profilesSampleRate: 0,
      }),
    );
    appSyncErrorReporter(SYNC_ERROR_KIND.Runtime, 'did not start: no database');
    expect(sentry.captureMessage).toHaveBeenCalledWith('did not start: no database', {
      level: 'error',
      tags: { kind: 'runtime' },
    });
    identifyUser('user-1');
    expect(sentry.setUser).toHaveBeenCalledWith({ id: 'user-1' });
  });
});
