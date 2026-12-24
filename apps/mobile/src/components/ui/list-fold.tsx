import type { ReactElement } from 'react';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON, type IconName } from './icon-shapes';
import { SignBox } from './sign-box';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly sign: IconName | ReactElement;
  readonly title: string;
  /** How many rows it folds. */
  readonly count: number;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly accessibilityLabel: string;
  readonly testID: string;
};

/** The name of a part of a list, which folds and unfolds its rows. */
export const ListFold = ({
  sign,
  title,
  count,
  isOpen,
  onToggle,
  accessibilityLabel,
  testID,
}: Props) => {
  const { theme } = useTheme();
  const { listFold, hairline } = theme.layout;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ expanded: isOpen }}
      onPress={onToggle}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: listFold.gap,
        minHeight: listFold.minHeight,
        borderBottomWidth: hairline,
        borderBottomColor: theme.colors.line,
      }}
    >
      <SignBox sign={sign} />
      <UiText size="item" weight="bold" style={{ flex: 1 }}>
        {title}
      </UiText>
      <UiText size="caption" weight="heading" tone="textSecondary">
        {String(count)}
      </UiText>
      <Icon name={isOpen ? ICON.Fold : ICON.Unfold} color={theme.colors.textSecondary} size="end" />
    </TapArea>
  );
};
