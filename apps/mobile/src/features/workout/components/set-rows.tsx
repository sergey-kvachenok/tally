import { EXERCISE_TYPE, type WorkoutDraft } from '@tally/shared/model';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { parseDurationInput, parseNumberInput } from '../lib/number-input';
import { ROW_FIELD } from '../actions/row-actions';
import { ROW_STATE, type CardView } from '../lib/feed-view';
import { ActiveSetRow } from './active-set-row';
import type { FeedUi } from './feed-ui';
import { RpeRow } from './rpe-row';
import { SetRow } from './set-row';
import { StepPanel } from './step-panel';

type Props = { readonly view: CardView; readonly draft: WorkoutDraft | null; readonly ui: FeedUi };

/** The rows of an open card: the active one with its panels, the others one line each. */
export const SetRows = ({ view, draft, ui }: Props) => {
  const { theme } = useTheme();
  const { actions } = ui;
  const timed = view.type === EXERCISE_TYPE.Time;
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {view.rows.map((row) => {
        const id = `set-${String(row.set.setNo)}-${view.card.id}`;
        const toggleWarmup = () => actions.toggleWarmup(view, row.set);
        if (row.state === ROW_STATE.Active) {
          return (
            <View key={row.set.id} style={{ gap: theme.spacing.xs }}>
              <ActiveSetRow
                card={view}
                row={row}
                draft={draft?.setId === row.set.id ? draft : null}
                testID={`active-${id}`}
                onCheck={actions.check}
                onStep={actions.step}
                onType={(field, text) => {
                  const value =
                    field === ROW_FIELD.Seconds ? parseDurationInput(text) : parseNumberInput(text);
                  if (value !== null) actions.type(field, value);
                }}
                onToggleWarmup={toggleWarmup}
                onUnitPress={ui.toggleStepPanel}
              />
              {ui.stepPanelOpen && !timed ? (
                <StepPanel card={view} actions={actions} testID="step-panel" />
              ) : null}
            </View>
          );
        }
        return (
          <View key={row.set.id} style={{ gap: theme.spacing.xs }}>
            <SetRow
              row={row}
              unit={view.unit}
              timed={timed}
              testID={id}
              onActivate={() => actions.activate({ cardId: view.card.id, setId: row.set.id })}
              onDelete={() => actions.deleteSet(view, row.set)}
              onMenu={() => {
                ui.openRowMenu(view, row.set);
              }}
              onToggleWarmup={toggleWarmup}
              onRpe={() => {
                ui.toggleRpe(row.set.id);
              }}
            />
            {ui.rpeFor === row.set.id && row.state === ROW_STATE.Done ? (
              <RpeRow
                set={row.set}
                testID={`rpe-${id}`}
                onPick={(rpe) => actions.setRpe(view, row.set, rpe)}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
};
