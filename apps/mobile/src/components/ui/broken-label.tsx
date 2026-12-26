import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = {
  readonly label: string;
  /** Its first word, and the other ones. */
  readonly first: string;
  readonly rest: string;
};

/** Counted as a letter at the end of a line too, so the words stand as far apart as in one text. */
const FIXED_SPACE = '\u00A0';

/**
 * A label that is broken into lines at its own width. A phone breaks a text inside a word that is too
 * long for its line; here the first word, the only long one of our labels, runs over the edge instead.
 */
export const BrokenLabel = ({ label, first, rest }: Props) => {
  const { labelOver } = useTheme().theme.layout.row;
  return (
    // One label for a screen reader.
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', marginRight: -labelOver }}
    >
      <UiText weight="semiBold">{first + FIXED_SPACE}</UiText>
      {/* Its margin takes the room to run over back: a line of several words ends at the label's edge. */}
      <UiText weight="semiBold" style={{ marginRight: labelOver }}>
        {rest}
      </UiText>
    </View>
  );
};
