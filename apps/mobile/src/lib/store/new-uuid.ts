import { randomUUID } from 'expo-crypto';

/**
 * The app's only UUID v4 source. Injected into dispatch (entity ids in payload builders) and used for
 * the ids of a form's new rows; nothing else creates ids.
 */
export const newUuid = (): string => randomUUID();
