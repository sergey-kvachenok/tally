import { LOCALE_NAMES, MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  DISTANCE_UNIT,
  THEME_MODE,
  THEME_NAME,
  type ThemeMode,
  type ThemeName,
  TIMER_SIGNAL,
  type UserSettings,
  WEIGHT_UNIT,
} from '@tally/shared/model';

/** The folded rows of the screen. */
export type SettingRow = keyof Omit<UserSettings, 'userId' | 'defaultRestSec'>;

/** «Таймер отдыха»: the setting is on or off; the chips need a word for each. */
export const REST_TIMER = { On: 'on', Off: 'off' } as const;
export type RestTimer = (typeof REST_TIMER)[keyof typeof REST_TIMER];
export const REST_TIMERS = Object.values(REST_TIMER);

// The choices of each setting, in the order of requirements 8: the order of their owners.
export const THEME_NAMES = Object.values(THEME_NAME);
export const THEME_MODES = Object.values(THEME_MODE);
export const TIMER_SIGNALS = Object.values(TIMER_SIGNAL);
export const WEIGHT_UNITS = Object.values(WEIGHT_UNIT);
export const DISTANCE_UNITS = Object.values(DISTANCE_UNIT);
export const LOCALE_CHOICES = LOCALE_NAMES.map(({ locale, name }) => ({
  value: locale,
  label: name,
}));

type Labels<T extends string> = Readonly<Record<T, MessageKey>>;

export const THEME_LABEL: Labels<ThemeName> = {
  [THEME_NAME.Chalk]: MESSAGE_KEY.ThemeChalk,
  [THEME_NAME.Clay]: MESSAGE_KEY.ThemeClay,
  [THEME_NAME.Steel]: MESSAGE_KEY.ThemeSteel,
  [THEME_NAME.Night]: MESSAGE_KEY.ThemeNight,
};

export const THEME_MODE_LABEL: Labels<ThemeMode> = {
  [THEME_MODE.System]: MESSAGE_KEY.ModeSystem,
  [THEME_MODE.Light]: MESSAGE_KEY.ModeLight,
  [THEME_MODE.Dark]: MESSAGE_KEY.ModeDark,
};

export const TIMER_SIGNAL_LABEL: Labels<UserSettings['timerSignal']> = {
  [TIMER_SIGNAL.Vibration]: MESSAGE_KEY.SignalVibration,
  [TIMER_SIGNAL.Sound]: MESSAGE_KEY.SignalSound,
};

export const WEIGHT_UNIT_LABEL: Labels<UserSettings['weightUnit']> = {
  [WEIGHT_UNIT.Kg]: MESSAGE_KEY.UnitKg,
  [WEIGHT_UNIT.Lb]: MESSAGE_KEY.UnitLb,
};

export const DISTANCE_UNIT_LABEL: Labels<UserSettings['distanceUnit']> = {
  [DISTANCE_UNIT.Km]: MESSAGE_KEY.UnitKm,
  [DISTANCE_UNIT.Mi]: MESSAGE_KEY.UnitMi,
};

export const REST_TIMER_LABEL: Labels<RestTimer> = {
  [REST_TIMER.On]: MESSAGE_KEY.On,
  [REST_TIMER.Off]: MESSAGE_KEY.Off,
};
