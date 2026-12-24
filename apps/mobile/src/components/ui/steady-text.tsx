import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { UiText } from './ui-text';

type Props = Omit<ComponentProps<typeof UiText>, 'children' | 'style' | 'lines' | 'testID'> & {
  readonly testID: string;
  readonly children: string;
  /** The widest text it is to show. */
  readonly widest: string;
};

/**
 * A text that changes by itself, in the place of its widest one: a change moves nothing beside it. The
 * text stands at the end of that place.
 */
export const SteadyText = ({ children, widest, testID, ...look }: Props) => (
  <View>
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.unseen}>
      <UiText {...look} lines={1}>
        {widest}
      </UiText>
    </View>
    <View style={styles.shown}>
      <UiText {...look} lines={1} testID={testID}>
        {children}
      </UiText>
    </View>
  </View>
);

const styles = StyleSheet.create({
  unseen: { opacity: 0 },
  shown: { position: 'absolute', top: 0, right: 0 },
});
