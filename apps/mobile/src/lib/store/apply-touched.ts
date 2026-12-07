import { TABLE_NAME } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { TouchedRow } from '../db/touched-rows';
import type { WorkoutProjection } from './app-state';
import { cardOrder, sameIds, setOrder } from './normalized';
import { exerciseInfoOf } from './project-exercises';
import { reuseRow } from './stable-rows';

// Point updates (state-model.md): the rows a command, a Realtime record or a pull touched are
// read back by id from the database the writer merged them into, and only those entries of
// the store change. A workout row that starts or ends the active workout is the one case that
// needs the full projection (the caller then runs it). A touched row of another workout means
// history changed: last time's sets are read again (the cache's only invalidation).

type Draft = {
  -readonly [K in keyof WorkoutProjection]: WorkoutProjection[K];
};

type OwnedSlice = 'cardsById' | 'setsById' | 'notesById' | 'setIdsByCard' | 'exerciseInfo';

/** Mutable copies made on first write, so untouched slices keep their identity. */
const copyOnWrite = (state: WorkoutProjection) => {
  const next: Draft = { ...state };
  const copied = new Set<keyof WorkoutProjection>();
  const slices: Record<OwnedSlice, Record<string, unknown>> = next;
  const own = (key: OwnedSlice): Record<string, unknown> => {
    if (!copied.has(key)) {
      slices[key] = { ...slices[key] };
      copied.add(key);
    }
    return slices[key];
  };
  return { next, own };
};

const touchedWorkout = (model: PhoneReadModel, state: WorkoutProjection, id: string) => {
  const active = model.getActiveWorkout(model.userId);
  if (active?.id !== state.workout?.id) return 'reproject';
  return id === active?.id ? reuseRow(state.workout, active) : state.workout;
};

/** The store after `rows` were written, or 'reproject' when the active workout changed. */
export const applyTouched = (
  model: PhoneReadModel,
  state: WorkoutProjection,
  rows: readonly TouchedRow[],
): WorkoutProjection | 'reproject' => {
  const { next, own } = copyOnWrite(state);
  const dirtyCards = new Set<string>();
  let order = false;
  let history = false;
  for (const { table, id } of rows) {
    if (table === TABLE_NAME.Workouts) {
      const workout = touchedWorkout(model, next, id);
      if (workout === 'reproject') return workout;
      next.workout = workout;
      history ||= id !== workout?.id;
    } else if (table === TABLE_NAME.UserSettings) {
      next.settings = reuseRow(next.settings, model.getSettings(model.userId));
    } else if (next.workout !== null) {
      const outcome = patchRow(model, { next, own, dirtyCards }, table, id);
      order ||= outcome === 'order';
      history ||= outcome === 'history';
    }
  }
  if (next.workout === null) return next;
  if (order) next.cardIds = sameIds(next.cardIds, cardOrder(Object.values(next.cardsById)));
  for (const cardId of dirtyCards) {
    const sets = Object.values(next.setsById).filter((s) => s.workoutExerciseId === cardId);
    own('setIdsByCard')[cardId] = sameIds(next.setIdsByCard[cardId], setOrder(sets));
  }
  ensureExerciseInfo(model, next, own, history);
  return next;
};

type Patch = {
  readonly next: Draft;
  readonly own: ReturnType<typeof copyOnWrite>['own'];
  readonly dirtyCards: Set<string>;
};

/** What a patched row changed beyond itself: the card order, or another workout (history). */
type Outcome = 'order' | 'history' | null;

/** One card, set, note, draft or library row of the active workout, or a row of history. */
const patchRow = (model: PhoneReadModel, p: Patch, table: string, id: string): Outcome => {
  const workoutId = p.next.workout?.id;
  switch (table) {
    case TABLE_NAME.WorkoutExercises: {
      const card = model.getWorkoutExercise(id);
      if (card !== null && card.workoutId === workoutId) {
        p.own('cardsById')[id] = reuseRow(p.next.cardsById[id], card);
        p.dirtyCards.add(id);
      } else if (id in p.next.cardsById) {
        Reflect.deleteProperty(p.own('cardsById'), id);
        Reflect.deleteProperty(p.own('setIdsByCard'), id);
      } else return 'history';
      return 'order';
    }
    case TABLE_NAME.Sets: {
      const set = model.getSet(id);
      const old = p.next.setsById[id];
      if (old !== undefined) p.dirtyCards.add(old.workoutExerciseId);
      if (set !== null && set.workoutExerciseId in p.next.cardsById) {
        p.own('setsById')[id] = reuseRow(old, set);
        p.dirtyCards.add(set.workoutExerciseId);
      } else if (old !== undefined) Reflect.deleteProperty(p.own('setsById'), id);
      else return 'history';
      return null;
    }
    case TABLE_NAME.Notes: {
      const note = model.getNote(id);
      if (note !== null && note.workoutId === workoutId) {
        p.own('notesById')[id] = reuseRow(p.next.notesById[id], note);
      } else if (id in p.next.notesById) Reflect.deleteProperty(p.own('notesById'), id);
      return null;
    }
    case TABLE_NAME.WorkoutDrafts:
      if (id === workoutId) p.next.draft = reuseRow(p.next.draft, model.getWorkoutDraft(id));
      return null;
    case TABLE_NAME.UserExercises:
      if (id in p.next.exerciseInfo) {
        const info = exerciseInfoOf(model, id, workoutId ?? '', p.next.exerciseInfo[id]);
        if (info === null) Reflect.deleteProperty(p.own('exerciseInfo'), id);
        else p.own('exerciseInfo')[id] = info;
      }
      return null;
    default:
      return null;
  }
};

/** Info of a card exercise the store does not have yet (a new or replacing card). */
const ensureExerciseInfo = (
  model: PhoneReadModel,
  next: Draft,
  own: ReturnType<typeof copyOnWrite>['own'],
  history: boolean,
): void => {
  const workoutId = next.workout?.id ?? '';
  const used = new Set(Object.values(next.cardsById).map((card) => card.exerciseId));
  for (const exerciseId of used) {
    const previous = next.exerciseInfo[exerciseId];
    if (previous !== undefined && !history) continue;
    const info = exerciseInfoOf(model, exerciseId, workoutId, previous, history);
    if (info !== null && info !== previous) own('exerciseInfo')[exerciseId] = info;
  }
  // The cache holds only exercises on a card (a replaced exercise's history goes).
  for (const exerciseId of Object.keys(next.exerciseInfo)) {
    if (!used.has(exerciseId)) Reflect.deleteProperty(own('exerciseInfo'), exerciseId);
  }
};
