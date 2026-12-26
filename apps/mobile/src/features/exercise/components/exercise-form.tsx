import {
  hasEquipment,
  hasGroup,
  hasTime,
  isCardio,
  resolveSettings,
  withTimerMode,
} from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import {
  APP_ROUTES,
  type CardioField,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  EXERCISE_TEST_ID,
  type ExerciseType,
  groupFieldsOf,
  type GroupKey,
  groupKeyOf,
  isBlank,
  NO_GROUP,
  type SetTimerMode,
  TAB,
} from '@tally/shared/model';
import { router } from 'expo-router';
import { Keyboard, View } from 'react-native';

import {
  Card,
  Footer,
  FormScroll,
  ICON,
  OutlinedButton,
  PrimaryButton,
  ReadOnly,
  Screen,
  Section,
  takeFocusedField,
  TextField,
  useOpenFold,
} from '@/components/ui';
import { type InArchive, Lookalike } from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { FormRow } from '../constants';
import { useExerciseForm } from '../hooks/use-exercise-form';
import { type OpenedForm, placeOf } from '../lib/exercise-draft';
import { ArchivedHint } from './archived-hint';
import { DeleteButton } from './delete-button';
import { DefaultsSection } from './defaults-section';
import { EquipmentRow } from './equipment-row';
import { FieldsSection } from './fields-section';
import { GroupSection } from './group-section';
import { HistoryAction } from './history-action';
import { TimerSection } from './timer-section';
import { TypeSection } from './type-section';

/** Back to where the form was opened from, or to `home` when nothing is under it; nothing is saved. */
const close = (home: string): void => {
  Keyboard.dismiss();
  if (router.canGoBack()) router.back();
  else router.replace(home);
};

type Props = {
  readonly opened: OpenedForm;
  /** With what the exercise is in the archive: the form is only looked at then. */
  readonly inArchive: InArchive | null;
};

/**
 * The form of a new exercise, of the user's own one and of one of the catalog (requirements 4.6, 4.7);
 * of one in the archive to look at (4.9).
 */
export const ExerciseForm = ({ opened, inArchive }: Props) => {
  const t = useMessages();
  const { theme } = useTheme();
  const form = useExerciseForm(opened, inArchive);
  const fold = useOpenFold<FormRow>();
  const { draft } = form.state;
  const { edit, isNew } = form;
  const isReadOnly = inArchive !== null;
  const goBack = () => {
    close(placeOf(opened)?.path ?? APP_ROUTES.tab(TAB.Library));
  };
  const { top, side, bottom, gap } = theme.layout.content;
  // A typed own value folds its row by itself: a tap on the title must not open it again.
  const toggle = (row: FormRow) => {
    const wasOpen = fold.open === row;
    if (!takeFocusedField()) return;
    if (wasOpen) fold.fold();
    else fold.toggle(row);
  };
  const chooseType = (type: ExerciseType) => {
    if (takeFocusedField()) form.chooseType(type);
  };
  const toggleField = (field: CardioField) => {
    if (takeFocusedField()) form.toggleField(field);
  };
  const chooseTimer = (mode: SetTimerMode) => {
    if (takeFocusedField()) edit((now) => withTimerMode(now, mode, form.defaults));
  };
  const chooseGroup = (group: GroupKey) => {
    if (!takeFocusedField()) return;
    edit((now) => ({
      ...now,
      ...(groupKeyOf(now) === group ? NO_GROUP : groupFieldsOf(group)),
    }));
  };
  return (
    <Screen
      testID={EXERCISE_TEST_ID.Screen}
      title={t(
        isReadOnly
          ? MESSAGE_KEY.ExerciseArchived
          : isNew
            ? MESSAGE_KEY.ExerciseNew
            : MESSAGE_KEY.ExerciseEdit,
      )}
      back={{ label: t(MESSAGE_KEY.Close), icon: ICON.Close, onPress: goBack }}
    >
      <FormScroll
        contentContainerStyle={{
          gap,
          paddingTop: top,
          paddingHorizontal: side,
          paddingBottom: bottom,
        }}
        footer={
          <Footer>
            {inArchive === null ? (
              <PrimaryButton
                testID={EXERCISE_TEST_ID.Save}
                label={t(isNew ? MESSAGE_KEY.Create : MESSAGE_KEY.Save)}
                isInactive={isBlank(draft.name)}
                onPress={form.save}
              />
            ) : (
              <PrimaryButton
                testID={EXERCISE_TEST_ID.Return}
                label={t(
                  inArchive.kind === 'group' ? MESSAGE_KEY.GroupReturn : MESSAGE_KEY.ExerciseReturn,
                )}
                onPress={form.bringBack}
              />
            )}
          </Footer>
        }
      >
        {inArchive === null ? null : <ArchivedHint inArchive={inArchive} />}
        <ReadOnly isReadOnly={isReadOnly}>
          <View style={{ gap: theme.layout.lookalike.top }}>
            <TextField
              testID={EXERCISE_TEST_ID.Name}
              look="title"
              label={t(MESSAGE_KEY.ExerciseName)}
              placeholder={t(MESSAGE_KEY.ExerciseName)}
              maxLength={EXERCISE_NAME_MAX_LENGTH}
              value={draft.name}
              onChangeText={(name) => {
                edit((now) => ({ ...now, name }));
              }}
              autoFocus={opened.draft.name === ''}
            />
            {isNew ? (
              <Lookalike name={draft.name} takes={form.offered.takes} onPick={form.pickFound} />
            ) : null}
          </View>
          <TypeSection types={form.offered.types} selected={draft.type} onChoose={chooseType} />
          {isCardio(draft) ? (
            <FieldsSection
              fields={form.offered.cardioFields}
              recorded={draft}
              onToggle={toggleField}
            />
          ) : null}
          <DefaultsSection form={form} fold={fold} onToggle={toggle} />
          {hasTime(draft) ? (
            <TimerSection
              selected={resolveSettings(draft, form.defaults).timerMode}
              plannedSec={draft.sets[0]?.timeSec ?? null}
              onChoose={chooseTimer}
            />
          ) : null}
          {hasEquipment(draft) ? (
            <Card>
              <EquipmentRow
                testID={EXERCISE_TEST_ID.Equipment}
                settings={draft}
                isOpen={fold.open === 'equipment'}
                onToggle={() => {
                  toggle('equipment');
                }}
                onChange={(change, isChosen) => {
                  edit(change);
                  if (isChosen) fold.fold();
                }}
              />
            </Card>
          ) : null}
          {hasGroup(draft) ? <GroupSection selected={draft} onChoose={chooseGroup} /> : null}
          <Section title={t(MESSAGE_KEY.Note)}>
            <TextField
              testID={EXERCISE_TEST_ID.Note}
              look="note"
              label={t(MESSAGE_KEY.Note)}
              placeholder={t(MESSAGE_KEY.NotePlaceholder)}
              maxLength={EXERCISE_NOTE_MAX_LENGTH}
              value={draft.note ?? ''}
              onChangeText={(note) => {
                edit((now) => ({ ...now, note }));
              }}
            />
          </Section>
        </ReadOnly>
        {opened.origin.kind === 'new' ? null : <HistoryAction workouts={opened.origin.workouts} />}
        {form.reset === null ? null : (
          <OutlinedButton
            testID={EXERCISE_TEST_ID.Reset}
            label={t(MESSAGE_KEY.ResetEdits)}
            icon={ICON.Restore}
            onPress={form.reset}
          />
        )}
        {form.archive === null ? null : (
          <OutlinedButton
            testID={EXERCISE_TEST_ID.Archive}
            label={t(MESSAGE_KEY.ExerciseArchive)}
            icon={ICON.Box}
            tone="warning"
            onPress={form.archive}
          />
        )}
        {form.remove === null ? null : (
          <DeleteButton id={opened.draft.id} name={opened.draft.name} onDelete={form.remove} />
        )}
      </FormScroll>
    </Screen>
  );
};
