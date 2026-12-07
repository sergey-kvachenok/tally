import { PREVIEW_SCENARIO, parsePreviewParams } from '@/lib/preview/preview-params';
import { appStore } from '@/lib/store/app-store';

import type { WorkoutUiState } from '../hooks/workout-ui-store';
import { selectFeedOrder } from './feed-selectors';

/** Web previews: the URL scenario opens a sheet, the step panel or an RPE row (read once). */
const initialOf = (): Partial<WorkoutUiState> => {
  const { scenario, query } = parsePreviewParams(window.location.search);
  const state = appStore.getState();
  const firstCard = selectFeedOrder(state)[0] ?? null;
  switch (scenario) {
    case PREVIEW_SCENARIO.Search:
      return { sheet: { kind: 'search', replaceCardId: null }, query };
    case PREVIEW_SCENARIO.Menu:
      return firstCard === null ? {} : { sheet: { kind: 'card', cardId: firstCard } };
    case PREVIEW_SCENARIO.Step:
      return { stepPanelOpen: true };
    case PREVIEW_SCENARIO.Done: {
      const setId = firstCard === null ? undefined : state.setIdsByCard[firstCard]?.[2];
      return setId === undefined ? {} : { rpeFor: setId };
    }
    default:
      return {};
  }
};

export const PREVIEW_INITIAL: Partial<WorkoutUiState> = initialOf();
