import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { Icon, ICON, Tile } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { useGroupGestures } from '../hooks/use-group-gestures';
import { GroupSheet } from './group-sheet';

/** «+ Группа», the last tile, and its sheet (requirements 4.8). */
export const NewGroupTile = () => {
  const t = useMessages();
  const { theme } = useTheme();
  const { create } = useGroupGestures();
  const [isAsking, setAsking] = useState(false);
  const box = theme.layout.tile.addBox;
  const close = () => {
    setAsking(false);
  };
  return (
    <>
      <Tile
        testID={LIBRARY_TEST_ID.NewGroup}
        name={t(MESSAGE_KEY.Group)}
        accessibilityLabel={t(MESSAGE_KEY.GroupNew)}
        isAdd
        onPress={() => {
          Keyboard.dismiss();
          setAsking(true);
        }}
      >
        <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={ICON.Plus} color={theme.colors.text} />
        </View>
      </Tile>
      {isAsking ? (
        <GroupSheet
          name={null}
          onClose={close}
          onSave={(name) => {
            const isCreated = create(name);
            if (isCreated) close();
            return isCreated;
          }}
        />
      ) : null}
    </>
  );
};
