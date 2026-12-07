import { type Clock, REFUSAL_REASON } from '@tally/shared/commands';
import type { DevicePlatform } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { clearSyncMeta, readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import type { CommandOutcome } from './apply-commands-transport';
import { type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { isNoSession } from './session-gateway';
import type { GatewayResult, SyncGateway } from './supabase-gateway';

// The server refuses StartWorkout / ClaimWorkout from a device without a devices row, so the
// row is upserted before the first send and remembered (per user) in sync_meta. A send that
// still answers device_not_registered forgets the mark: the device registers again and each
// such command is sent once more; a second refusal of the same command quarantines it.

/** What the app knows about its own install; null = unknown, and registration refuses. */
export type InstallInfo = {
  readonly platform: DevicePlatform | null;
  readonly appVersion: string | null;
};

export type RegistrarDeps = {
  readonly db: LocalDb;
  readonly gateway: Pick<SyncGateway, 'upsertDevice'>;
  readonly userId: string;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly install: InstallInfo;
};

export type DeviceRegistrar = {
  /** Registers unless already registered for this user. Never rejects. */
  readonly ensure: () => Promise<GatewayResult>;
  /** Forget the mark so the next ensure registers again. */
  readonly forget: () => void;
  /** True once per command refused device_not_registered: keep it in the outbox. */
  readonly shouldResend: (outcome: CommandOutcome) => boolean;
};

const register = async (deps: RegistrarDeps): Promise<GatewayResult> => {
  const { appVersion, platform } = deps.install;
  if (platform === null || appVersion === null) {
    return { ok: false, detail: 'the platform or the app version is unknown' };
  }
  try {
    const result = await deps.gateway.upsertDevice({
      id: deps.deviceId,
      userId: deps.userId,
      platform,
      appVersion,
      lastSeenAt: deps.clock().toISOString(),
    });
    if (result.ok) writeSyncMeta(deps.db, SYNC_META_KEY.DeviceRegisteredFor, deps.userId);
    return result;
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};

export const createDeviceRegistrar = (deps: RegistrarDeps): DeviceRegistrar => {
  let running: Promise<GatewayResult> | null = null;
  const resent = new Set<string>();
  const isRegistered = (): boolean =>
    readSyncMeta(deps.db, SYNC_META_KEY.DeviceRegisteredFor) === deps.userId;
  return {
    ensure: () => {
      if (isRegistered()) return Promise.resolve({ ok: true });
      running ??= register(deps).finally(() => {
        running = null;
      });
      return running;
    },
    forget: () => {
      clearSyncMeta(deps.db, SYNC_META_KEY.DeviceRegisteredFor);
    },
    shouldResend: ({ commandId, refusalReason }) => {
      if (refusalReason !== REFUSAL_REASON.DeviceNotRegistered || commandId === null) return false;
      if (resent.has(commandId)) return false;
      resent.add(commandId);
      return true;
    },
  };
};

/**
 * A flush that registers the device first. If the flush stops with `resend` (the server did
 * not know the device), the mark is forgotten, the device registers again and one more flush
 * sends the kept commands.
 */
export const flushAsRegistered =
  (registrar: DeviceRegistrar, flush: () => Promise<FlushResult>) =>
  async (): Promise<FlushResult> => {
    const once = async (): Promise<FlushResult> => {
      const registered = await registrar.ensure();
      if (registered.ok) return flush();
      // Without the stored user's session nothing was tried: that is the session's condition.
      const failure = isNoSession(registered.detail)
        ? SENDER_FAILURE.NoSession
        : SENDER_FAILURE.Unregistered;
      return { ok: false, failure, detail: registered.detail };
    };
    const first = await once();
    if (first.ok || first.failure !== SENDER_FAILURE.Resend) return first;
    registrar.forget();
    return once();
  };
