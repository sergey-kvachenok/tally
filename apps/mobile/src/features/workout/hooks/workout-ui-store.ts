import { createContext, useContext } from 'react';
import { createStore, type StoreApi, useStore } from 'zustand';

import type { WorkoutActions } from '../actions/workout-actions';

// The screen's own state (never commands, never persisted): the open card, the open sheet, the
// step panel, the RPE row. A store per screen so each card subscribes to its own boolean.

export type WorkoutSheet =
  | { readonly kind: 'search'; readonly replaceCardId: string | null }
  | { readonly kind: 'card'; readonly cardId: string }
  | { readonly kind: 'row'; readonly cardId: string; readonly setId: string }
  | { readonly kind: 'note'; readonly cardId: string | null }
  | { readonly kind: 'workout' };

export type WorkoutUiState = {
  readonly expandedCardId: string | null;
  readonly sheet: WorkoutSheet | null;
  readonly stepPanelOpen: boolean;
  readonly rpeFor: string | null;
  /** Text the search sheet opens with (screen previews). */
  readonly query: string;
  /** The card being dragged by its handle (its translation is an Animated value). */
  readonly dragging: string | null;
};

export type WorkoutUiStore = StoreApi<WorkoutUiState>;

export const createWorkoutUiStore = (initial: Partial<WorkoutUiState> = {}): WorkoutUiStore =>
  createStore<WorkoutUiState>()(() => ({
    expandedCardId: null,
    sheet: null,
    stepPanelOpen: false,
    rpeFor: null,
    query: '',
    dragging: null,
    ...initial,
  }));

/** The drag of a card by its handle: stable functions; moves never re-render the list. */
export type DragController = {
  readonly start: (cardId: string) => void;
  readonly move: (dy: number) => void;
  readonly drop: (cardId: string, dy: number) => void;
  /** TalkBack: one place up (-1) or down (1). */
  readonly step: (cardId: string, direction: 1 | -1) => void;
};

/** Where each card sits in the feed (onLayout), for drops and for scrolling to a card. */
export type CardLayout = { readonly y: number; readonly height: number };

/** What the feed's components get from the screen: gestures, the UI store, the drag. */
export type WorkoutScreenContext = {
  readonly actions: WorkoutActions;
  readonly ui: WorkoutUiStore;
  readonly drag: DragController;
  readonly layouts: Map<string, CardLayout>;
  /** A card was laid out (keeps the open card in place after a reorder). */
  readonly onCardLayout: (cardId: string, layout: CardLayout) => void;
};

export const WorkoutContext = createContext<WorkoutScreenContext | null>(null);

export const useWorkoutContext = (): WorkoutScreenContext => {
  const ctx = useContext(WorkoutContext);
  if (ctx === null) throw new Error('useWorkoutContext() needs <WorkoutContext.Provider>');
  return ctx;
};

/** One slice of the screen's UI state (a primitive or a stored object). */
export const useWorkoutUi = <T>(selector: (state: WorkoutUiState) => T): T =>
  useStore(useWorkoutContext().ui, selector);

/** Sets part of the UI state. */
export const setUi = (ui: WorkoutUiStore, patch: Partial<WorkoutUiState>): void => {
  ui.setState(patch);
};
