import { MESSAGE_KEY } from '@tally/shared/i18n';

import { Stepper } from '@/components/ui';
import { useLocale, useMessages } from '@/lib/i18n/use-messages';
import { nextNumber, type NumberRules, readNumber } from '@/lib/number-entry/number-rules';
import { showRefused } from '@/lib/store/show-message';

type Props = {
  readonly label: string;
  readonly rules: NumberRules;
  /** Null is an empty value. */
  readonly value: number | null;
  /** A finished gesture changed the number; false: the change was not made. */
  readonly onChange: (value: number | null) => boolean;
  /** The number being typed, null for a text that is none; undefined: the typing ended. */
  readonly onTyping?: (value: number | null | undefined) => void;
  /** An emptied field is refused and the number stays. */
  readonly isRequired?: boolean;
  /** The last row of its group has no line under it. */
  readonly isLast?: boolean;
  readonly testID: string;
};

/** A row "label, −, number, +" by the rules of its number; a refused text is said and changes nothing. */
export const NumberStepper = ({
  label,
  rules,
  value,
  onChange,
  onTyping,
  isRequired = false,
  isLast = false,
  testID,
}: Props) => {
  const t = useMessages();
  const locale = useLocale();
  const { kind } = rules;
  return (
    <Stepper
      testID={testID}
      label={label}
      lessLabel={t(MESSAGE_KEY.Less)}
      moreLabel={t(MESSAGE_KEY.More)}
      keyboardType={kind.keyboardType}
      isLast={isLast}
      value={value}
      format={(number) => kind.format(locale, number)}
      parse={(text) => {
        const typed = readNumber(rules, text, locale);
        if (typed.ok && !(isRequired && typed.value === null)) return typed;
        showRefused(typed.ok ? { key: kind.wrong } : typed.message);
        return null;
      }}
      next={(from, direction) => nextNumber(rules, from, direction)}
      onCommit={onChange}
      onTyping={
        onTyping &&
        ((text) => {
          const typed = text === null ? undefined : readNumber(rules, text, locale);
          onTyping(typed?.ok === false ? null : typed?.value);
        })
      }
    />
  );
};
