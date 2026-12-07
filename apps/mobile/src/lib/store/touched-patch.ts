import type { WorkoutProjection } from './app-state';

// The mutable working copy of one point update: slices are copied on their first write, so
// untouched slices keep their identity; what changed beyond single rows is recorded.

type Draft = { -readonly [K in keyof WorkoutProjection]: WorkoutProjection[K] };

type OwnedSlice = 'cardsById' | 'setsById' | 'notesById' | 'setIdsByCard' | 'exerciseInfo';

export type Patch = {
  readonly next: Draft;
  readonly own: (key: OwnedSlice) => Record<string, unknown>;
  /** Cards whose set list may have changed. */
  readonly dirtyCards: Set<string>;
  /** Touched set ids (the only candidates a card's list gains). */
  readonly touchedSets: Set<string>;
  /** Cards that left the active workout in this update (their sets go with them). */
  readonly droppedCards: Set<string>;
  /** A card was added, removed or changed: order and exercise info are recomputed. */
  cardsChanged: boolean;
  /** A row of another workout changed: last time's sets are read again. */
  history: boolean;
};

export const createPatch = (state: WorkoutProjection): Patch => {
  const next: Draft = { ...state };
  const copied = new Set<OwnedSlice>();
  const slices: Record<OwnedSlice, Record<string, unknown>> = next;
  return {
    next,
    own: (key) => {
      if (!copied.has(key)) {
        slices[key] = { ...slices[key] };
        copied.add(key);
      }
      return slices[key];
    },
    dirtyCards: new Set(),
    touchedSets: new Set(),
    droppedCards: new Set(),
    cardsChanged: false,
    history: false,
  };
};

/** Removes a card, its set list and its sets. */
export const dropCard = (p: Patch, cardId: string): void => {
  for (const setId of p.next.setIdsByCard[cardId] ?? []) {
    Reflect.deleteProperty(p.own('setsById'), setId);
  }
  Reflect.deleteProperty(p.own('cardsById'), cardId);
  Reflect.deleteProperty(p.own('setIdsByCard'), cardId);
  p.droppedCards.add(cardId);
  p.dirtyCards.delete(cardId);
  p.cardsChanged = true;
};
