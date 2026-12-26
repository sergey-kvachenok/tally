import type { ReactNode } from 'react';

import { useTheme } from '@/lib/theme/use-theme';

import { useChoiceOpacity } from './read-only';
import { TapArea } from './tap-area';

type Props = {
  /** The picture has no name on the screen: TalkBack says it. */
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
  readonly children: ReactNode;
};

/** One choice as a small picture; the chosen one has a stronger border and a ground. */
export const PictureChoice = ({ label, selected, onPress, testID, children }: Props) => {
  const { theme } = useTheme();
  const { pictures, border, strongBorder } = theme.layout;
  const opacityOf = useChoiceOpacity();
  const width = selected ? strongBorder : border;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        alignItems: 'center',
        // The stronger border grows inwards.
        paddingVertical: pictures.padding - (width - border),
        borderWidth: width,
        borderColor: selected ? theme.colors.text : theme.colors.line,
        borderRadius: pictures.radius,
        backgroundColor: selected ? theme.colors.surface : undefined,
        opacity: opacityOf(selected),
      }}
    >
      {children}
    </TapArea>
  );
};
