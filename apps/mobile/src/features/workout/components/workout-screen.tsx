import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, TAB } from '@tally/shared/model';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { selectDraft, selectWorkout } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useWorkoutActions } from '../hooks/use-workout-actions';
import { useWorkoutFeed } from '../hooks/use-workout-feed';
import { useWorkoutUi, type WorkoutUiInitial } from '../hooks/use-workout-ui';
import { previewInitial } from '../lib/preview-initial';
import { FeedList } from './feed-list';
import { WorkoutHeader } from './workout-header';
import { WorkoutSheets } from './workout-sheets';

type Props = {
  readonly testID: string;
  /** Screen previews open a sheet or panel straight away; the app passes nothing. */
  readonly initial?: WorkoutUiInitial;
};

const goBack = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace(APP_ROUTES.tab(TAB.Today));
};

/** The workout: one feed of cards, the active row inside it, sheets for everything else. */
export const WorkoutScreen = ({ testID, initial = previewInitial() }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useMessages();
  const workout = useAppStore(selectWorkout);
  const draft = useAppStore(selectDraft);
  const feed = useWorkoutFeed();
  const actions = useWorkoutActions();
  const { ui, sheet, setSheet } = useWorkoutUi(feed, actions, initial);
  if (workout === null || feed === null)
    return <View testID={testID} style={{ flex: 1, backgroundColor: theme.colors.background }} />;
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <WorkoutHeader
        title={t(MESSAGE_KEY.WorkoutTitle)}
        startedAt={workout.startedAt}
        onBack={goBack}
        onMenu={() => {
          setSheet({ kind: 'workout' });
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          paddingBottom: insets.bottom + theme.touch.actionDp * 2,
          gap: theme.spacing.md,
        }}
      >
        {feed.cards.length === 0 ? (
          <UiText size="body" tone="textSecondary" center>
            {t(MESSAGE_KEY.WorkoutEmpty)}
          </UiText>
        ) : (
          <FeedList cards={feed.cards} draft={draft} ui={ui} />
        )}
        <TapArea
          testID="add-exercise"
          accessibilityLabel={t(MESSAGE_KEY.AddExercise)}
          onPress={() => {
            setSheet({ kind: 'search', replace: null });
          }}
          style={{
            minHeight: theme.touch.actionDp,
            alignItems: 'center',
            borderRadius: theme.radii.button,
            borderWidth: theme.layout.focusLine,
            borderStyle: 'dashed',
            borderColor: theme.colors.line,
          }}
        >
          <UiText size="body" weight="semiBold" tone="textSecondary">
            {t(MESSAGE_KEY.AddExercise)}
          </UiText>
        </TapArea>
      </ScrollView>
      <WorkoutSheets
        sheet={sheet}
        feed={feed}
        workout={workout}
        ui={ui}
        actions={actions}
        open={setSheet}
        {...(initial.query === undefined ? {} : { initialQuery: initial.query })}
      />
    </View>
  );
};
