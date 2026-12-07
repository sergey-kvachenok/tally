import type { ComponentType } from 'react';

// Web is only the screen preview target (decisions/platform.md): nothing is reported from it.

type RootComponent = ComponentType<Record<string, unknown>>;

/** Never starts on web (the DSN argument of the native version is ignored). */
export const startErrorReporting = (): boolean => false;

/** The root layout as is. */
export const wrapRoot = (root: RootComponent): RootComponent => root;
