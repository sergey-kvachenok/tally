import { MESSAGE_KEY } from '@tally/shared/i18n';

import { BottomSheet, type MenuItem, MenuList, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

type Props = {
  readonly title: string;
  readonly items: readonly MenuItem[];
  readonly testID: string;
  readonly onClose: () => void;
};

/** "⋯" and long-press menus: a titled list of actions; picking one closes the sheet. */
export const MenuSheet = ({ title, items, testID, onClose }: Props) => {
  const t = useMessages();
  const closing = items.map((item) => ({
    ...item,
    onPress: () => {
      onClose();
      item.onPress();
    },
  }));
  return (
    <BottomSheet visible onClose={onClose} testID={testID} closeLabel={t(MESSAGE_KEY.Close)}>
      <UiText size="body" weight="bold">
        {title}
      </UiText>
      <MenuList items={closing} testID={`${testID}-items`} />
    </BottomSheet>
  );
};
