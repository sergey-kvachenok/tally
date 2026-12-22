import { type Choice, ChoiceChips, FoldRow } from '@/components/ui';
import { useRenderProbe } from '@/lib/perf/render-probe';

import type { OpenFold } from '../hooks/use-open-fold';
import type { SettingRow } from '../constants';

type Props<T extends string> = {
  readonly row: SettingRow;
  readonly title: string;
  readonly hint?: string;
  readonly choices: readonly Choice<T>[];
  readonly selected: T;
  /** The folded row's text, when it is not the chosen chip's. */
  readonly value?: string;
  /** Applies the choice; false when it was not taken, and the row stays open. */
  readonly onChoose: (value: T) => boolean;
  readonly fold: OpenFold<SettingRow>;
  readonly isLast?: boolean;
};

/** A setting that is one of several values: a choice folds the row again. */
export const ChoiceSetting = <T extends string>({
  row,
  title,
  hint,
  choices,
  selected,
  value,
  onChoose,
  fold,
  isLast = false,
}: Props<T>) => {
  useRenderProbe('ChoiceSetting');
  const testID = `setting-${row}`;
  return (
    <FoldRow
      testID={testID}
      title={title}
      value={value ?? choices.find((choice) => choice.value === selected)?.label ?? selected}
      isOpen={fold.open === row}
      onToggle={() => {
        fold.toggle(row);
      }}
      isLast={isLast}
      {...(hint === undefined ? {} : { hint })}
    >
      <ChoiceChips
        testID={testID}
        choices={choices}
        selected={selected}
        onChoose={(chosen) => {
          if (onChoose(chosen)) fold.fold();
        }}
      />
    </FoldRow>
  );
};
