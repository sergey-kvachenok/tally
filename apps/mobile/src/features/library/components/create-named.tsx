import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { Keyboard, View } from 'react-native';

import { AddButton } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

/** «Создать «…»» with the text of the search, which becomes the name (requirements 4.3). */
export const CreateNamed = ({ name }: { readonly name: string }) => {
  const format = useFormatMessage();
  const { listEnd } = useTheme().theme.layout;
  return (
    <View style={{ marginTop: listEnd.top }}>
      <AddButton
        testID={LIBRARY_TEST_ID.Create}
        label={format({ key: MESSAGE_KEY.LibraryCreateNamed, params: { name } })}
        place="list"
        onPress={() => {
          Keyboard.dismiss();
          router.push(APP_ROUTES.newExercise({ name }));
        }}
      />
    </View>
  );
};
