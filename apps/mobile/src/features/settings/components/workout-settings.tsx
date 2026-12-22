import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { UserSettings } from '@tally/shared/model';

import { RowGroup } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

import {
  DISTANCE_UNIT_LABEL,
  DISTANCE_UNITS,
  type SettingRow,
  TIMER_SIGNAL_LABEL,
  TIMER_SIGNALS,
  WEIGHT_UNIT_LABEL,
  WEIGHT_UNITS,
} from '../constants';
import { useChangeSettings } from '../hooks/use-change-settings';
import type { OpenFold } from '../hooks/use-open-fold';
import { playSignalExample } from '../lib/play-signal-example';
import { ChoiceSetting } from './choice-setting';
import { RestTimerSetting } from './rest-timer-setting';

type Props = { readonly settings: UserSettings; readonly fold: OpenFold<SettingRow> };

/** «Тренировка»: the timer's signal, the default units and the default rest. */
export const WorkoutSettings = ({ settings, fold }: Props) => {
  const t = useMessages();
  const change = useChangeSettings(settings);
  const chooseSignal = (timerSignal: UserSettings['timerSignal']): boolean => {
    const taken = change({ timerSignal });
    if (taken) playSignalExample(timerSignal);
    return taken;
  };
  return (
    <RowGroup title={t(MESSAGE_KEY.SettingsWorkout)}>
      <ChoiceSetting
        row="timerSignal"
        title={t(MESSAGE_KEY.SettingSignal)}
        hint={t(MESSAGE_KEY.SettingSignalHint)}
        choices={TIMER_SIGNALS.map((value) => ({ value, label: t(TIMER_SIGNAL_LABEL[value]) }))}
        selected={settings.timerSignal}
        onChoose={chooseSignal}
        fold={fold}
      />
      <ChoiceSetting
        row="weightUnit"
        title={t(MESSAGE_KEY.SettingWeightUnit)}
        hint={t(MESSAGE_KEY.SettingUnitHint)}
        choices={WEIGHT_UNITS.map((value) => ({ value, label: t(WEIGHT_UNIT_LABEL[value]) }))}
        selected={settings.weightUnit}
        onChoose={(weightUnit) => change({ weightUnit })}
        fold={fold}
      />
      <ChoiceSetting
        row="distanceUnit"
        title={t(MESSAGE_KEY.SettingDistanceUnit)}
        hint={t(MESSAGE_KEY.SettingUnitHint)}
        choices={DISTANCE_UNITS.map((value) => ({ value, label: t(DISTANCE_UNIT_LABEL[value]) }))}
        selected={settings.distanceUnit}
        onChoose={(distanceUnit) => change({ distanceUnit })}
        fold={fold}
      />
      <RestTimerSetting settings={settings} fold={fold} />
    </RowGroup>
  );
};
