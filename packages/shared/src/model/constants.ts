// Global domain constants. Statuses, locales, theme names: named once, reused everywhere.

export const USER_STATUS = { Active: 'active', Blocked: 'blocked' } as const;
export type UserStatus = (typeof USER_STATUS)[keyof typeof USER_STATUS];

export const LOCALE = { Ru: 'ru', En: 'en', Pl: 'pl' } as const;
export type Locale = (typeof LOCALE)[keyof typeof LOCALE];
export const LOCALES: readonly Locale[] = [LOCALE.Ru, LOCALE.En, LOCALE.Pl];
export const DEFAULT_LOCALE: Locale = LOCALE.Ru;

export const THEME_NAME = { Chalk: 'chalk', Clay: 'clay', Steel: 'steel', Night: 'night' } as const;
export type ThemeName = (typeof THEME_NAME)[keyof typeof THEME_NAME];
export const DEFAULT_THEME: ThemeName = THEME_NAME.Chalk;

export const THEME_MODE = { System: 'system', Light: 'light', Dark: 'dark' } as const;
export type ThemeMode = (typeof THEME_MODE)[keyof typeof THEME_MODE];
export const DEFAULT_THEME_MODE: ThemeMode = THEME_MODE.System;

export const COLOR_SCHEME = { Light: 'light', Dark: 'dark' } as const;
export type ColorScheme = (typeof COLOR_SCHEME)[keyof typeof COLOR_SCHEME];

export const WEIGHT_UNIT = { Kg: 'kg', Lb: 'lb' } as const;
export type WeightUnit = (typeof WEIGHT_UNIT)[keyof typeof WEIGHT_UNIT];

/** A Postgres numeric(precision, scale) column; Zod refuses what the column would round. */
export type DecimalColumn = { readonly precision: number; readonly scale: number };
/** sets.weight_kg / planned_weight_kg / input_value: numeric(7, 2) (0008). */
export const SET_WEIGHT_DECIMAL: DecimalColumn = { precision: 7, scale: 2 };
/** sets.distance_m: numeric(8, 1) (0008). */
export const DISTANCE_M_DECIMAL: DecimalColumn = { precision: 8, scale: 1 };
/** body_weight_entries.weight_kg: numeric(5, 2) (0008). */
export const BODY_WEIGHT_DECIMAL: DecimalColumn = { precision: 5, scale: 2 };
/** user_exercises.step_kg / step_lb: numeric(5, 2) (0004). */
export const EXERCISE_STEP_DECIMAL: DecimalColumn = { precision: 5, scale: 2 };

/** Undo toast lifetime: every destructive action is reversible for this long (UI principles). */
export const UNDO_WINDOW_MS = 5_000;
