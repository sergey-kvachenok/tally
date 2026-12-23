import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID } from '@tally/shared/model';

import { Switch, takeFocusedField } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

type Props<U extends string> = {
  readonly units: readonly U[];
  readonly labels: Readonly<Record<U, MessageKey>>;
  readonly selected: U;
  readonly onChoose: (unit: U) => void;
};

/** «Единицы» beside «По умолчанию»: the unit of the weights, or of the distance. */
export const UnitSwitch = <U extends string>({ units, labels, selected, onChoose }: Props<U>) => {
  const t = useMessages();
  return (
    <Switch
      testID={EXERCISE_TEST_ID.Units}
      label={t(MESSAGE_KEY.Units)}
      choices={units.map((value) => ({ value, label: t(labels[value]) }))}
      selected={selected}
      onChoose={(unit) => {
        if (takeFocusedField()) onChoose(unit);
      }}
    />
  );
};
