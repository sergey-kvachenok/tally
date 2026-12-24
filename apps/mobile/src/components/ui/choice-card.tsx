import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { useChoiceOpacity } from './read-only';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly name: string;
  readonly example: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
};

/** One choice as a card: an icon, its name and an example; the chosen one is filled. */
export const ChoiceCard = ({ icon, name, example, selected, onPress, testID }: Props) => {
  const { theme } = useTheme();
  const { choiceCard, border } = theme.layout;
  const c = theme.colors;
  const opacityOf = useChoiceOpacity();
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={`${name}, ${example}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flexGrow: 1,
        justifyContent: 'flex-start',
        gap: choiceCard.gap,
        minHeight: choiceCard.minHeight,
        padding: choiceCard.padding,
        borderWidth: border,
        borderColor: selected ? c.accent : c.line,
        borderRadius: theme.radii.button,
        backgroundColor: selected ? c.accent : undefined,
        opacity: opacityOf(selected),
      }}
    >
      <Icon name={icon} color={selected ? c.onAccentIcon : c.text} />
      <UiText weight="bold" tone={selected ? 'onAccent' : 'text'}>
        {name}
      </UiText>
      <UiText
        size="caption"
        tone={selected ? 'onAccent' : 'textSecondary'}
        style={{ opacity: selected ? theme.opacity.chosenDetail : 1 }}
      >
        {example}
      </UiText>
    </TapArea>
  );
};
