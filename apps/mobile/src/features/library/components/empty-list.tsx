import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly text: string; readonly testID: string };

/** What stands in the place of a list that has nothing. */
export const EmptyList = ({ text, testID }: Props) => {
  const { emptyList } = useTheme().theme.layout;
  return (
    <View
      style={{
        paddingTop: emptyList.top,
        paddingHorizontal: emptyList.side,
        paddingBottom: emptyList.bottom,
      }}
    >
      <UiText tone="textSecondary" testID={testID}>
        {text}
      </UiText>
    </View>
  );
};
