import { describe, expect, it } from 'vitest';

import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { mount } from '@/testing/render-harness';

import { createWorkoutFixture } from '../testing/workout-fixture';
import { useDragController } from './use-drag-controller';
import { type CardLayout, createWorkoutUiStore, type DragController } from './workout-ui-store';

// A drag moves an Animated value only: no store hears a move, so no list renders (state-model.md).

describe('drag of a card', () => {
  it('a move notifies no store; the drop reorders once', () => {
    appStore.setState(INITIAL_APP_STATE, true);
    const f = createWorkoutFixture({ cards: 3 }, undefined, appStore);
    const ui = createWorkoutUiStore();
    const layouts = new Map<string, CardLayout>(
      [0, 1, 2].map((i) => [f.cardId(i), { y: i * 60, height: 60 }]),
    );
    let drag: DragController | null = null;
    const Host = () => {
      drag = useDragController(f.actions, ui, layouts).drag;
      return null;
    };
    const m = mount(<Host />);
    let heard = 0;
    const offApp = appStore.subscribe(() => (heard += 1));
    const offUi = ui.subscribe(() => (heard += 1));
    const controller = drag as unknown as DragController;
    controller.start(f.cardId(0));
    heard = 0;
    for (let dy = 0; dy <= 130; dy += 10) controller.move(dy);
    expect(heard).toBe(0);
    controller.drop(f.cardId(0), 130);
    expect(appStore.getState().cardIds).toEqual([f.cardId(1), f.cardId(2), f.cardId(0)]);
    offApp();
    offUi();
    m.unmount();
  });
});
