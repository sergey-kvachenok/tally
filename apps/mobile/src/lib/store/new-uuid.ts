import { randomUUID } from 'expo-crypto';

/**
 * The app's only UUID v4 source. Injected into dispatch (commandId, entity ids in payload
 * builders), and used for the device id and the ids of a form's new rows; nothing else creates ids.
 */
export const newUuid = (): string => randomUUID();
