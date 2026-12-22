import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { ThemeName, UserSettings } from '@tally/shared/model';

import { RowGroup } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { READY_THEMES } from '@/lib/theme/themes';

import {
  LOCALE_CHOICES,
  type SettingRow,
  THEME_LABEL,
  THEME_MODE_LABEL,
  THEME_MODES,
  THEME_NAMES,
} from '../constants';
import { showRefused, useChangeSettings } from '../hooks/use-change-settings';
import type { OpenFold } from '../hooks/use-open-fold';
import { ChoiceSetting } from './choice-setting';

type Props = { readonly settings: UserSettings; readonly fold: OpenFold<SettingRow> };

/** «Приложение»: the language, the theme and the light or dark look. */
export const AppSettings = ({ settings, fold }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const change = useChangeSettings(settings);
  const themeParam = (theme: ThemeName) => ({ theme: { key: THEME_LABEL[theme] } });
  const chooseTheme = (theme: ThemeName): boolean => {
    if (READY_THEMES.includes(theme)) return change({ theme });
    showRefused({ key: MESSAGE_KEY.ToastThemeLater, params: themeParam(theme) });
    return false;
  };
  return (
    <RowGroup title={t(MESSAGE_KEY.SettingsApp)}>
      <ChoiceSetting
        row="locale"
        title={t(MESSAGE_KEY.SettingLanguage)}
        hint={t(MESSAGE_KEY.SettingLanguageHint)}
        choices={LOCALE_CHOICES}
        selected={settings.locale}
        onChoose={(locale) => change({ locale })}
        fold={fold}
      />
      <ChoiceSetting
        row="theme"
        title={t(MESSAGE_KEY.SettingTheme)}
        choices={THEME_NAMES.map((theme) => ({
          value: theme,
          label: READY_THEMES.includes(theme)
            ? t(THEME_LABEL[theme])
            : format({ key: MESSAGE_KEY.ThemeLater, params: themeParam(theme) }),
        }))}
        selected={settings.theme}
        value={t(THEME_LABEL[settings.theme])}
        onChoose={chooseTheme}
        fold={fold}
      />
      <ChoiceSetting
        row="themeMode"
        title={t(MESSAGE_KEY.SettingMode)}
        hint={t(MESSAGE_KEY.SettingModeHint)}
        choices={THEME_MODES.map((mode) => ({ value: mode, label: t(THEME_MODE_LABEL[mode]) }))}
        selected={settings.themeMode}
        onChoose={(themeMode) => change({ themeMode })}
        fold={fold}
        isLast
      />
    </RowGroup>
  );
};
