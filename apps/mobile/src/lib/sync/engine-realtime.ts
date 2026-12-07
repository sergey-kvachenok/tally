import type { SyncEngineDeps } from './sync-engine-deps';

// The engine's Realtime subscription to other devices' commands. It runs only while the
// stored user's session is active: started with the engine (the gateway subscribes only with
// that session, session-gateway.ts), stopped when the session is lost, started again when
// "Sign in again" brings it back; a record arriving without the session is ignored.

export type EngineRealtime = { readonly start: () => void; readonly stop: () => void };

export const createEngineRealtime = (
  deps: Pick<SyncEngineDeps, 'gateway' | 'deviceId'>,
  isActive: () => boolean,
  onForeignRecord: (record: unknown) => void,
): EngineRealtime => {
  let unsubscribe: (() => void) | null = null;
  const onRecord = (record: unknown): void => {
    if (isActive()) onForeignRecord(record);
  };
  const stop = (): void => {
    unsubscribe?.();
    unsubscribe = null;
  };
  return {
    start: () => {
      stop();
      unsubscribe = deps.gateway.subscribeForeignCommands(deps.deviceId, onRecord);
    },
    stop,
  };
};
