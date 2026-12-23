import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { UserSettings } from '@tally/shared/model';

import { NumberStepper } from '@/components/number-stepper';
import { ChoiceChips, FoldRow, type OpenFold } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { formatMinutesSeconds } from '@/lib/number-entry/minutes-seconds';
import { REST_RULES } from '@/lib/number-entry/rest-rules';

import { REST_TIMER, REST_TIMER_LABEL, REST_TIMERS, type SettingRow } from '../constants';
import { useChangeSettings } from '../hooks/use-change-settings';

type Props = { readonly settings: UserSettings; readonly fold: OpenFold<SettingRow> };

const ROW: SettingRow = 'restTimerEnabled';
const TEST_ID = `setting-${ROW}`;

/** «Таймер отдыха»: on or off, and the default rest while it is on. */
export const RestTimerSetting = ({ settings, fold }: Props) => {
  const t = useMessages();
  const change = useChangeSettings(settings);
  const isOn = settings.restTimerEnabled;
  const offHint = t(MESSAGE_KEY.SettingRestTimerHintOff);
  return (
    <FoldRow
      testID={TEST_ID}
      title={t(MESSAGE_KEY.SettingRestTimer)}
      value={isOn ? formatMinutesSeconds(settings.defaultRestSec) : t(REST_TIMER_LABEL.off)}
      isOpen={fold.open === ROW}
      onToggle={() => {
        fold.toggle(ROW);
      }}
      isLast
      hint={isOn ? `${t(MESSAGE_KEY.SettingRestTimerHintOwn)} ${offHint}` : offHint}
    >
      <ChoiceChips
        testID={TEST_ID}
        choices={REST_TIMERS.map((value) => ({ value, label: t(REST_TIMER_LABEL[value]) }))}
        selected={isOn ? REST_TIMER.On : REST_TIMER.Off}
        onChoose={(value) => {
          if (change({ restTimerEnabled: value === REST_TIMER.On })) fold.fold();
        }}
      />
      {isOn ? (
        <NumberStepper
          testID={`${TEST_ID}-rest`}
          label={t(MESSAGE_KEY.Rest)}
          rules={REST_RULES}
          value={settings.defaultRestSec}
          isRequired
          onChange={(defaultRestSec) => {
            if (defaultRestSec !== null) change({ defaultRestSec });
          }}
        />
      ) : null}
    </FoldRow>
  );
};
