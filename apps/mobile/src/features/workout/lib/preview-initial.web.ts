import { PREVIEW_SCENARIO, parsePreviewParams } from '@/lib/preview/preview-params';

import type { WorkoutUiInitial } from '../hooks/use-workout-ui';

/** Web previews: the scenario in the URL opens a sheet, the step panel or an RPE row. */
export const previewInitial = (): WorkoutUiInitial => {
  const { scenario, query } = parsePreviewParams(window.location.search);
  switch (scenario) {
    case PREVIEW_SCENARIO.Search:
      return { sheet: 'search', query };
    case PREVIEW_SCENARIO.Menu:
      return { sheet: 'card' };
    case PREVIEW_SCENARIO.Step:
      return { stepPanelOpen: true };
    case PREVIEW_SCENARIO.Done:
      return { rpeSetNo: 3 };
    default:
      return {};
  }
};
