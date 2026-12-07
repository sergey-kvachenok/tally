import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, TAB } from '@tally/shared/model';
import { router } from 'expo-router';
import { type ComponentRef, useCallback, useMemo, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useDragController } from '../hooks/use-drag-controller';
import { useFollowActive } from '../hooks/use-follow-active';
import { useWorkoutActions } from '../hooks/use-workout-actions';
import {
  createWorkoutUiStore,
  setUi,
  WorkoutContext,
  type WorkoutScreenContext,
} from '../hooks/workout-ui-store';
import { PREVIEW_INITIAL } from '../lib/preview-initial';
import { FeedList } from './feed-list';
import { TimedSignals } from './timed-signals';
import { WorkoutHeader } from './workout-header';
import { WorkoutSheets } from './workout-sheets';

const goBack = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace(APP_ROUTES.tab(TAB.Today));
};

/** The workout: one feed of cards, the active row inside it, sheets for everything else. */
export const WorkoutScreen = ({ testID }: { readonly testID: string }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useMessages();
  const startedAt = useAppStore((s) => s.workout?.startedAt ?? null);
  const empty = useAppStore((s) => s.cardIds.length === 0);
  const actions = useWorkoutActions();
  const [ui] = useState(() => createWorkoutUiStore(PREVIEW_INITIAL));
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { layouts, onCardLayout, onScroll } = useFollowActive(ui, scroll);
  const { drag, dragY } = useDragController(actions, ui, layouts);
  const context = useMemo<WorkoutScreenContext>(
    () => ({ actions, ui, drag, layouts, onCardLayout }),
    [actions, ui, drag, layouts, onCardLayout],
  );
  const openMenu = useCallback(() => {
    setUi(ui, { sheet: { kind: 'workout' } });
  }, [ui]);
  const openSearch = useCallback(() => {
    setUi(ui, { sheet: { kind: 'search', replaceCardId: null } });
  }, [ui]);
  const scrolled = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      onScroll(e.nativeEvent.contentOffset.y);
    },
    [onScroll],
  );
  const styles = useMemo(
    () => ({
      root: { flex: 1, backgroundColor: theme.colors.background },
      content: {
        padding: theme.spacing.md,
        paddingBottom: insets.bottom + theme.touch.actionDp * 2,
        gap: theme.spacing.md,
      },
      add: {
        minHeight: theme.touch.actionDp,
        alignItems: 'center' as const,
        borderRadius: theme.radii.button,
        borderWidth: theme.layout.focusLine,
        borderStyle: 'dashed' as const,
        borderColor: theme.colors.line,
      },
    }),
    [theme, insets.bottom],
  );
  if (startedAt === null) return <View testID={testID} style={styles.root} />;
  return (
    <WorkoutContext.Provider value={context}>
      <View testID={testID} style={styles.root}>
        <WorkoutHeader
          title={t(MESSAGE_KEY.WorkoutTitle)}
          startedAt={startedAt}
          onBack={goBack}
          onMenu={openMenu}
        />
        <TimedSignals />
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          onScroll={scrolled}
          scrollEventThrottle={16}
        >
          {empty ? (
            <UiText size="body" tone="textSecondary" center>
              {t(MESSAGE_KEY.WorkoutEmpty)}
            </UiText>
          ) : (
            <FeedList dragY={dragY} />
          )}
          <TapArea
            testID="add-exercise"
            accessibilityLabel={t(MESSAGE_KEY.AddExercise)}
            onPress={openSearch}
            style={styles.add}
          >
            <UiText size="body" weight="semiBold" tone="textSecondary">
              {t(MESSAGE_KEY.AddExercise)}
            </UiText>
          </TapArea>
        </ScrollView>
        <WorkoutSheets />
      </View>
    </WorkoutContext.Provider>
  );
};
