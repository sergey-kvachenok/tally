import { registerDeviceAnswerSchema } from '@tally/shared/commands';
import { ROW_SCHEMAS, TABLE_NAME, TABLE_OWNER } from '@tally/shared/model';
import type { z } from 'zod';

import type { LocalDb } from '../db/local-db';
import { deleteSyncMeta, readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { CLIENT_RPC } from './client-rpc.generated';
import { classifyCall, type StopClass, SYNC_CLASS, SYNC_PHASE } from './outcome-class';
import { callServer, type ServerCallDeps } from './server-call';

// The phone registers itself with its account through register_device before its first send
// (decisions/account.md, "The phone registers itself"; decisions/offline.md, "Devices"). Its
// state is durable, in sync_meta:
//
// - the seed: the first settings row as it was created on the phone (written with that row), the
//   row a new account's first settings row is made of. It is never made again from the current
//   row: edits reach the server only through their commands; only its owner changes, when the
//   phone gets its account (rebind-owner.ts). Deleted once a registration succeeded;
// - the user a registration succeeded for: never cleared to ask for another one;
// - "register again": set when the server answered device_not_registered; that registration
//   sends no seed (the account's row exists by then) and clears it.
//
// A first registration without a valid seed is held and reported before any call.

/** The seed's shape: the stored settings row, the one owner of the table's fields. */
const seedSchema = ROW_SCHEMAS[TABLE_NAME.UserSettings];
export type RegistrationSeed = z.infer<typeof seedSchema>;

/** Stores the seed; called in the transaction that writes the phone's first settings row. */
export const writeRegistrationSeed = (db: LocalDb, row: RegistrationSeed): void => {
  writeSyncMeta(db, SYNC_META_KEY.FirstSettingsRow, JSON.stringify(row));
};

const readSeed = (db: LocalDb): RegistrationSeed | null => {
  const text = readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow);
  if (text === null) return null;
  try {
    const parsed = seedSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

const SEED_OWNER = TABLE_OWNER[TABLE_NAME.UserSettings];

/**
 * Makes a seed of `from` the account's (in the transaction that rewrites the phone's owner). A seed
 * that cannot be read stays as it is: the registration holds on it and says so.
 */
export const rebindRegistrationSeed = (db: LocalDb, from: string, to: string): void => {
  const seed = readSeed(db);
  if (seed?.[SEED_OWNER] === from) writeRegistrationSeed(db, { ...seed, [SEED_OWNER]: to });
};

/** Records that the server asked this user's phone to register again (in the settling transaction). */
export const markReregisterNeeded = (db: LocalDb, userId: string): void => {
  writeSyncMeta(db, SYNC_META_KEY.ReregisterNeeded, userId);
};

type RegistrationNeed = 'first' | 'again' | null;

const registrationNeed = (db: LocalDb, userId: string): RegistrationNeed => {
  if (readSyncMeta(db, SYNC_META_KEY.RegisteredUserId) !== userId) return 'first';
  return readSyncMeta(db, SYNC_META_KEY.ReregisterNeeded) === userId ? 'again' : null;
};

export type RegistrationResult =
  | { readonly ok: true; /** Registered by this call. */ readonly isNew: boolean }
  | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

export type RegistrationDeps = {
  readonly db: LocalDb;
  readonly call: ServerCallDeps;
  readonly deviceId: string;
};

const { RegisterDevice } = CLIENT_RPC;

/** Registers the phone when its state asks for it; a registered phone makes no call. */
export const ensureRegistered = async (deps: RegistrationDeps): Promise<RegistrationResult> => {
  const { db, call: callDeps } = deps;
  const need = registrationNeed(db, callDeps.userId);
  if (need === null) return { ok: true, isNew: false };
  const seed = need === 'first' ? readSeed(db) : null;
  if (need === 'first' && seed === null) {
    const detail = 'the first settings row the registration is seeded with is missing or invalid';
    return { ok: false, cls: SYNC_CLASS.RegistrationRefused, detail };
  }
  const call = await callServer(callDeps, RegisterDevice.name, {
    [RegisterDevice.args.deviceId]: deps.deviceId,
    [RegisterDevice.args.settings]: seed,
  });
  if (!call.ok) {
    return { ok: false, cls: classifyCall(SYNC_PHASE.Register, call, 0), detail: call.detail };
  }
  const answer = registerDeviceAnswerSchema.safeParse(call.data);
  if (!answer.success) {
    return { ok: false, cls: SYNC_CLASS.Malformed, detail: 'an unreadable registration answer' };
  }
  if (!answer.data.open) {
    return { ok: false, cls: SYNC_CLASS.NotOpen, detail: 'another phone is the open one' };
  }
  db.transaction(() => {
    writeSyncMeta(db, SYNC_META_KEY.RegisteredUserId, callDeps.userId);
    deleteSyncMeta(db, SYNC_META_KEY.FirstSettingsRow);
    deleteSyncMeta(db, SYNC_META_KEY.ReregisterNeeded);
  });
  return { ok: true, isNew: true };
};
