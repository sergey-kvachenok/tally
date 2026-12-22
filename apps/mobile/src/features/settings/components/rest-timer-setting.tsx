import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { UserSettings } from '@tally/shared/model';

import { ChoiceChips, FoldRow, Stepper } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

import { REST_TIMER, REST_TIMER_LABEL, REST_TIMERS, type SettingRow } from '../constants';
import { showRefused, useChangeSettings } from '../hooks/use-change-settings';
import type { OpenFold } from '../hooks/use-open-fold';
import { formatMinutesSeconds } from '../lib/minutes-seconds';
import { nextRest, readRest } from '../lib/rest-seconds';

type Props = { readonly settings: UserSettings; readonly fold: OpenFold<SettingRow> };

const ROW: SettingRow = 'restTimerEnabled';
const TEST_ID = `setting-${ROW}`;

const parseRest = (text: string): number | null => {
  const typed = readRest(text);
  if (typed.ok) return typed.sec;
  showRefused(typed.message);
  return null;
};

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
        <Stepper
          testID={`${TEST_ID}-rest`}
          label={t(MESSAGE_KEY.Rest)}
          lessLabel={t(MESSAGE_KEY.Less)}
          moreLabel={t(MESSAGE_KEY.More)}
          // Digits with a dot or a comma, which stand for «:» (minutes-seconds.ts).
          keyboardType="decimal-pad"
          value={settings.defaultRestSec}
          format={formatMinutesSeconds}
          parse={parseRest}
          next={nextRest}
          onCommit={(defaultRestSec) => {
            change({ defaultRestSec });
          }}
        />
      ) : null}
    </FoldRow>
  );
};
