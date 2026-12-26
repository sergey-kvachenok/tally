import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type ExerciseType, LIBRARY_TEST_ID } from '@tally/shared/model';
import { memo } from 'react';

import { Icon, ICON, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { TYPE_ICON } from '../constants';
import { useLibrary } from '../hooks/use-library';
import type { LibraryExercise } from '../lib/library';
import { lookalikeOf } from '../lib/lookalike';

type OnPick = (id: string, name: string) => void;
type Found = {
  readonly id: string;
  readonly name: string;
  readonly type: ExerciseType;
  readonly onPick: OnPick;
};

const FoundExercise = memo(function FoundExercise({ id, name, type, onPick }: Found) {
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
        onPick(id, name);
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

type Props = {
  readonly name: string;
  /** Which exercises may be offered. */
  readonly takes: (exercise: LibraryExercise) => boolean;
  /** A stable function. */
  readonly onPick: OnPick;
};

/** «Возможно, это: … ›»: the exercise of the library a new name looks like (requirements 4.6). */
export const Lookalike = ({ name, takes, onPick }: Props) => {
  const found = lookalikeOf((useLibrary()?.exercises ?? []).filter(takes), name);
  return found === undefined ? null : (
    <FoundExercise id={found.id} name={found.name} type={found.type} onPick={onPick} />
  );
};
