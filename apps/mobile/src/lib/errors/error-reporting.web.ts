// Web is only the screen preview target (decisions/platform.md): nothing is reported from it.

/** Never starts on web (the DSN argument of the native version is ignored). */
export const startErrorReporting = (): boolean => false;
