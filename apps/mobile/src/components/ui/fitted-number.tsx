import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { OneLine } from './one-line';
import { UiText } from './ui-text';
import { useFittedSize } from './use-fitted-size';

type Props = {
  readonly text: string;
  readonly tone: 'text' | 'textSecondary';
};

/** A number in a column: one wider than the column is drawn smaller, so that it is seen whole. */
export const FittedNumber = ({ text, tone }: Props) => {
  const { theme } = useTheme();
  const { size, place, line, onLayout, onLineLayout } = useFittedSize(
    text,
    theme.type.setNumber.size,
  );
  return (
    <View ref={place} onLayout={onLayout} style={styles.place}>
      <OneLine ref={line} onLayout={onLineLayout}>
        <UiText size="setNumber" weight="heading" tone={tone} style={{ fontSize: size }}>
          {text}
        </UiText>
      </OneLine>
    </View>
  );
};

const styles = StyleSheet.create({
  place: { alignSelf: 'stretch', alignItems: 'center', overflow: 'hidden' },
});
