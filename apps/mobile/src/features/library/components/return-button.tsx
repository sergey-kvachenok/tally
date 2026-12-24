import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useContext } from 'react';

import { ICON, PillButton } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { OneAtATimeContext } from '../hooks/use-one-at-a-time';

type Props = {
  /** What comes back. */
  readonly name: string;
  readonly onPress: () => void;
  readonly testID: string;
};

/** «Вернуть» at the end of a row of the archive. */
export const ReturnButton = ({ name, onPress, testID }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const oneAtATime = useContext(OneAtATimeContext);
  return (
    <PillButton
      testID={testID}
      icon={ICON.Restore}
      label={t(MESSAGE_KEY.ArchiveReturn)}
      accessibilityLabel={format({ key: MESSAGE_KEY.ArchiveReturnNamed, params: { name } })}
      onPress={() => {
        oneAtATime(onPress);
      }}
    />
  );
};
