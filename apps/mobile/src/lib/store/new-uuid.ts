import { randomUUID } from 'expo-crypto';

/**
 * The app's only UUID v4 source. Injected into dispatch (commandId, entity ids in payload
 * builders) and used once for the device id; nothing else creates ids.
 */
export const newUuid = (): string => randomUUID();
