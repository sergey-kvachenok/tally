import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, type ExerciseType, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo } from 'react';
import { Keyboard } from 'react-native';

import { Icon, ICON, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { TYPE_ICON } from '../constants';
import { useLibrary } from '../hooks/use-library';
import { lookalikeOf } from '../lib/lookalike';

type Found = { readonly id: string; readonly name: string; readonly type: ExerciseType };

/** Its form takes the place of the new one, so «back» does not return to the draft. */
const FoundExercise = memo(function FoundExercise({ id, name, type }: Found) {
  useRenderProbe('Lookalike');
  const t = useMessages();
  const { theme } = useTheme();
  const { gap, side, padding, radius, height } = theme.layout.lookalike;
  const c = theme.colors;
  const maybe = t(MESSAGE_KEY.ExerciseLookalike);
  return (
    <TapArea
      testID={LIBRARY_TEST_ID.Lookalike}
      accessibilityLabel={`${maybe} ${name}`}
      onPress={() => {
        Keyboard.dismiss();
        router.replace(APP_ROUTES.exercise(id));
      }}
      drawnHeight={height}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap,
        paddingHorizontal: side,
        paddingVertical: padding,
        borderRadius: radius,
        backgroundColor: c.surface,
      }}
    >
      <Icon name={TYPE_ICON[type]} color={c.text} />
      <UiText style={{ flex: 1 }}>
        {`${maybe} `}
        <UiText weight="bold">{name}</UiText>
      </UiText>
      <Icon name={ICON.Forward} color={c.text} />
    </TapArea>
  );
});

/** «Возможно, это: … ›»: the exercise of the library a new name looks like (requirements 4.6). */
export const Lookalike = ({ name }: { readonly name: string }) => {
  const found = lookalikeOf(useLibrary()?.exercises ?? [], name);
  return found === undefined ? null : (
    <FoundExercise id={found.id} name={found.name} type={found.type} />
  );
};
