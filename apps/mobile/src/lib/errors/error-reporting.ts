import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import type { ComponentType } from 'react';

import type { SentryDsn } from '../../config/env';
import { APP_ERROR_KIND, TRACES_SAMPLE_RATE } from './constants';
import { attachRemoteSink, type RemoteErrorSink, reportError } from './error-sink';

// Sentry for the phone app (project tally-mobile). Starts only with a DSN; release and dist
// are the runtime version (fingerprint), so an OTA update and its native build share them.
// No PII: sendDefaultPii off and every event keeps only the anonymous user id.

const sentrySink: RemoteErrorSink = {
  message: (kind, detail) => {
    Sentry.captureMessage(detail, { level: 'error', tags: { kind } });
  },
  exception: (kind, error, detail) => {
    Sentry.captureException(error, { tags: { kind }, extra: { detail } });
  },
  identify: (userId) => {
    Sentry.setUser({ id: userId });
  },
};

type RootComponent = ComponentType<Record<string, unknown>>;

type WithUser = { user?: { readonly id?: string | number; readonly [field: string]: unknown } };

/** Drops every user field but the id (no IP, email, name); an event without one has none. */
export const keepUserIdOnly = <E extends WithUser>(event: E): E => {
  const { user, ...rest } = event;
  return (user?.id === undefined ? rest : { ...rest, user: { id: user.id } }) as E;
};

const appEnvironment = (): string | undefined => {
  const extra: Record<string, unknown> = Constants.expoConfig?.extra ?? {};
  return typeof extra.appEnv === 'string' ? extra.appEnv : undefined;
};

/** Starts Sentry when the build has a DSN; false (and no SDK work) without one. */
export const startErrorReporting = (dsn: SentryDsn): boolean => {
  if (dsn.kind === 'invalid') reportError(APP_ERROR_KIND.ErrorReporting, dsn.detail);
  if (dsn.kind !== 'on') return false;
  const runtime = Updates.runtimeVersion ?? undefined;
  const environment = appEnvironment();
  Sentry.init({
    dsn: dsn.dsn,
    ...(environment === undefined ? {} : { environment }),
    ...(runtime === undefined ? {} : { release: runtime, dist: runtime }),
    // Still the switch the native SDKs read; its successor (dataCollection) is JS only here.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    sendDefaultPii: false,
    tracesSampleRate: TRACES_SAMPLE_RATE,
    profilesSampleRate: 0,
    beforeSend: keepUserIdOnly,
    beforeSendTransaction: keepUserIdOnly,
  });
  attachRemoteSink(sentrySink);
  return true;
};

/** Sentry's root wrapper (touch breadcrumbs, native crash context) around the root layout. */
export const wrapRoot = (root: RootComponent): RootComponent => Sentry.wrap(root);
