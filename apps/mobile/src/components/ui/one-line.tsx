import type { ComponentRef, ReactNode, Ref } from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  /** The view as wide as the text in it. */
  readonly ref: Ref<ComponentRef<typeof View>>;
  readonly onLayout?: () => void;
  readonly children: ReactNode;
};

/** Gives a text all the width it asks for, however narrow the place it is centred in. */
export const OneLine = ({ ref, onLayout, children }: Props) => (
  <View style={styles.room}>
    <View ref={ref} onLayout={onLayout}>
      {children}
    </View>
  </View>
);

const styles = StyleSheet.create({
  // Wider than any number at any text size.
  room: { width: 2_000, flexDirection: 'row', justifyContent: 'center' },
});
