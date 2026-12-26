import { MESSAGE_KEY } from '@tally/shared/i18n';
import { Keyboard, View } from 'react-native';

import { AddButton } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly testID: string;
  /** What is typed in the search. */
  readonly query: string;
  /** Opens the form with the text as the name. */
  readonly onCreate: (name: string) => void;
};

/** «Создать «…»» with the text of the search, which becomes the name (requirements 4.3, 5.5). */
export const CreateNamed = ({ testID, query, onCreate }: Props) => {
  const format = useFormatMessage();
  const { listEnd } = useTheme().theme.layout;
  const name = query.trim();
  return (
    <View style={{ marginTop: listEnd.top }}>
      <AddButton
        testID={testID}
        label={format({ key: MESSAGE_KEY.LibraryCreateNamed, params: { name } })}
        place="list"
        onPress={() => {
          Keyboard.dismiss();
          onCreate(name);
        }}
      />
    </View>
  );
};
