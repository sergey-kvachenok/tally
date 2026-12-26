import type { ErrorEvent } from '@sentry/react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ERROR_KIND, type ErrorKind } from './constants';
import { startErrorReporting } from './error-reporting';
import { attachRemoteSink, reportError } from './error-sink';

type Options = {
  readonly beforeSend: (
    event: ErrorEvent,
    hint: { originalException?: unknown },
  ) => ErrorEvent | null;
  readonly [option: string]: unknown;
};
const sentry = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));
vi.mock('@sentry/react-native', () => sentry);
vi.mock('expo-updates', () => ({ runtimeVersion: null }));
vi.mock('expo-constants', () => ({ default: {} }));

const logged = vi.fn();

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(logged);
  expect(startErrorReporting({ kind: 'on', dsn: 'https://key@example.com/1' })).toBe(true);
});
afterEach(() => {
  attachRemoteSink(null);
  vi.restoreAllMocks();
  for (const mock of [sentry.init, sentry.captureException, logged]) mock.mockReset();
});

const options = () => sentry.init.mock.calls[0]?.[0] as Options;
/** Kind, operation and cause of everything handed to Sentry. */
const sent = () =>
  sentry.captureException.mock.calls.map(([error, { tags }]) => [
    (tags as { kind: string }).kind,
    (tags as { operation: string }).operation,
    (error as Error).message,
  ]);

describe('what is sent', () => {
  it.each<[ErrorKind, boolean]>([
    [ERROR_KIND.Crash, true],
    [ERROR_KIND.Render, true],
    [ERROR_KIND.Runtime, true],
    [ERROR_KIND.LocalApply, true],
    [ERROR_KIND.Signal, true],
    [ERROR_KIND.IncompleteRows, true],
    [ERROR_KIND.WebFonts, false],
    [ERROR_KIND.ErrorReporting, false],
  ])('of the kind %s: %s; the log has it either way', (kind, isSent) => {
    reportError(kind, 'broke', new Error('why'));
    expect(sent()).toEqual(isSent ? [[kind, 'broke', 'why']] : []);
    expect(logged).toHaveBeenCalledExactlyOnceWith(`[tally] ${kind}: broke: why`);
  });

  it('is one failure once per start; another cause or operation of the kind is another', () => {
    const { LocalApply } = ERROR_KIND;
    reportError(LocalApply, 'StartWorkout not applied', new Error('disk is full'));
    reportError(LocalApply, 'StartWorkout not applied', new Error('database is locked'));
    reportError(LocalApply, 'StartWorkout not applied', new Error('disk is full'));
    reportError(LocalApply, 'EditWorkoutSet not applied', 'disk is full');
    reportError(LocalApply, 'StartWorkout not applied', new TypeError('disk is full'));
    expect(sent()).toEqual([
      ['local_apply', 'StartWorkout not applied', 'disk is full'],
      ['local_apply', 'StartWorkout not applied', 'database is locked'],
      ['local_apply', 'EditWorkoutSet not applied', 'disk is full'],
      ['local_apply', 'StartWorkout not applied', 'disk is full'],
    ]);
    expect(logged).toHaveBeenCalledTimes(5);
  });

  it('is an uncaught error once per start too', () => {
    const { beforeSend } = options();
    const pass = (text: string) =>
      beforeSend({ type: undefined }, { originalException: new Error(text) }) !== null;
    expect([pass('a'), pass('b'), pass('a')]).toEqual([true, true, false]);
  });

  it('is no session, trace, screenshot or touch, of the native side either', () => {
    expect(options()).toMatchObject({
      sendDefaultPii: false,
      maxBreadcrumbs: 0,
      enableAutoSessionTracking: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
    });
    for (const rate of ['tracesSampleRate', 'profilesSampleRate', 'replaysOnErrorSampleRate']) {
      expect(options()).not.toHaveProperty(rate);
    }
  });
});

it('a report holds its kind, the stack and the versions, and nothing of the user', () => {
  const stacktrace = { frames: [{ filename: 'app:///main.js', function: 'save', lineno: 7 }] };
  const report = options().beforeSend(
    {
      type: undefined,
      event_id: 'e1',
      level: 'error',
      release: 'r1',
      message: 'Жим лёжа',
      tags: { kind: 'local_apply', operation: 'CreateExercise not applied', 'device.name': 'Ann' },
      user: { id: 'installation' },
      breadcrumbs: [{ category: 'touch', message: 'Жим лёжа' }],
      extra: { detail: 'Жим лёжа' },
      request: { url: 'app:///' },
      contexts: {
        app: { app_version: '0.1.0', app_start_time: 'today' },
        os: { name: 'Android', version: '16', rooted: false },
        device: { name: 'Ann’s phone', id: 'installation' },
      },
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Жим лёжа',
            stacktrace,
            mechanism: { type: 'generic', handled: true, data: { id: 'x' } },
          },
        ],
      },
    },
    {},
  );
  expect(report).toEqual({
    event_id: 'e1',
    level: 'error',
    release: 'r1',
    tags: { kind: 'local_apply', operation: 'CreateExercise not applied' },
    contexts: {
      app: { app_version: '0.1.0' },
      os: { name: 'Android', version: '16' },
      react_native_context: {},
      ota_updates: {},
    },
    exception: {
      values: [{ type: 'TypeError', stacktrace, mechanism: { type: 'generic', handled: true } }],
    },
  });
});
