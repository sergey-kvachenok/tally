// Global domain constants. Locales, theme names, units: named once, reused everywhere.

export const LOCALE = { Ru: 'ru', En: 'en', Pl: 'pl' } as const;
export type Locale = (typeof LOCALE)[keyof typeof LOCALE];
export const LOCALES: readonly Locale[] = [LOCALE.Ru, LOCALE.En, LOCALE.Pl];
/** The language when the phone's is none of LOCALES (requirements 8, «Язык»). */
export const FALLBACK_LOCALE: Locale = LOCALE.En;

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
export const DISTANCE_UNIT = { Km: 'km', Mi: 'mi' } as const;
export type DistanceUnit = (typeof DISTANCE_UNIT)[keyof typeof DISTANCE_UNIT];

/** How the timers signal (requirements 8, «Сигнал таймера»): one of the two. */
export const TIMER_SIGNAL = { Vibration: 'vibration', Sound: 'sound' } as const;

/**
 * A rest in seconds (requirements 2.3 «Отдых», 4.6 «Ввод с клавиатуры»): «0:00» is no rest, any
 * other rest is at least REST_MIN_SEC; the default rest is DEFAULT_REST_SEC.
 */
export const REST_NONE_SEC = 0;
export const REST_MIN_SEC = 5;
export const DEFAULT_REST_SEC = 90;
/** One tap of − or + on a rest (requirements 2.3 «Отдых»). */
export const REST_STEP_SEC = 15;

/** Undo toast lifetime: every destructive action is reversible for this long (UI principles). */
export const UNDO_WINDOW_MS = 5_000;
