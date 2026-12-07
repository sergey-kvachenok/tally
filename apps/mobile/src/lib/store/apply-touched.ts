import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { PhoneReadModel } from '../db/phone-read-model';
import type { TouchedRow } from '../db/touched-rows';
import type { WorkoutProjection } from './app-state';
import { exerciseInfosOf } from './exercise-infos';
import { cardOrder, sameIds, setOrder } from './normalized';
import { createPatch, dropCard, type Patch } from './touched-patch';
import { reuseRow } from './stable-rows';

// Point updates (state-model.md): the rows a command touched are read back by id, one
// statement per table, cards before sets whatever the order of the rows, and only those
// entries of the store change. A workout row that starts or ends the active workout needs the
// full projection (the caller runs it). A touched row of another workout means history
// changed: last time's sets are read again. Equal to projectModel (property test).

const T = TABLE_NAME;

const groupByTable = (rows: readonly TouchedRow[]): ReadonlyMap<TableName, readonly string[]> => {
  const groups = new Map<TableName, string[]>();
  for (const { table, id } of rows) {
    const ids = groups.get(table) ?? [];
    if (!ids.includes(id)) ids.push(id);
    groups.set(table, ids);
  }
  return groups;
};

/** The store after `rows` were written, or 'reproject' when the active workout changed. */
export const applyTouched = (
  model: PhoneReadModel,
  state: WorkoutProjection,
  rows: readonly TouchedRow[],
): WorkoutProjection | 'reproject' => {
  const groups = groupByTable(rows);
  const p = createPatch(state);
  const workouts = groups.get(T.Workouts);
  if (workouts !== undefined) {
    const active = model.getActiveWorkout(model.userId);
    if (active?.id !== state.workout?.id) return 'reproject';
    if (active !== null && workouts.includes(active.id))
      p.next.workout = reuseRow(state.workout, active);
    p.history ||= workouts.some((id) => id !== active?.id);
  }
  if (groups.has(T.UserSettings))
    p.next.settings = reuseRow(state.settings, model.getSettings(model.userId));
  const workoutId = p.next.workout?.id;
  if (workoutId === undefined) return p.next;
  patchCards(model, p, groups.get(T.WorkoutExercises) ?? [], workoutId);
  patchSets(model, p, groups.get(T.Sets) ?? []);
  patchNotes(model, p, groups.get(T.Notes) ?? [], workoutId);
  if (groups.get(T.WorkoutDrafts)?.includes(workoutId) === true)
    p.next.draft = reuseRow(state.draft, model.getWorkoutDraft(workoutId));
  reorderSets(p);
  if (p.cardsChanged)
    p.next.cardIds = sameIds(state.cardIds, cardOrder(Object.values(p.next.cardsById)));
  refreshInfos(model, p, workoutId, groups.get(T.UserExercises) ?? []);
  return p.next;
};

const patchCards = (model: PhoneReadModel, p: Patch, ids: readonly string[], workoutId: string) => {
  if (ids.length === 0) return;
  const found = new Map(model.getRowsByIds(T.WorkoutExercises, ids).map((c) => [c.id, c]));
  for (const id of ids) {
    const card = found.get(id);
    if (card?.workoutId === workoutId) {
      p.own('cardsById')[id] = reuseRow(p.next.cardsById[id], card);
      if (!(id in p.next.setIdsByCard)) p.own('setIdsByCard')[id] = [];
      p.cardsChanged = true;
    } else if (id in p.next.cardsById) dropCard(p, id);
    else if (card !== undefined) p.history = true;
  }
};

const patchSets = (model: PhoneReadModel, p: Patch, ids: readonly string[]) => {
  if (ids.length === 0) return;
  const found = new Map(model.getRowsByIds(T.Sets, ids).map((s) => [s.id, s]));
  for (const id of ids) {
    const set = found.get(id);
    const old = p.next.setsById[id];
    if (old !== undefined) p.dirtyCards.add(old.workoutExerciseId);
    if (set !== undefined && set.workoutExerciseId in p.next.cardsById) {
      p.own('setsById')[id] = reuseRow(old, set);
      p.dirtyCards.add(set.workoutExerciseId);
      p.touchedSets.add(id);
    } else if (old !== undefined) Reflect.deleteProperty(p.own('setsById'), id);
    else if (set !== undefined && !p.droppedCards.has(set.workoutExerciseId)) p.history = true;
  }
};

const patchNotes = (model: PhoneReadModel, p: Patch, ids: readonly string[], workoutId: string) => {
  if (ids.length === 0) return;
  const found = new Map(model.getRowsByIds(T.Notes, ids).map((n) => [n.id, n]));
  for (const id of ids) {
    const note = found.get(id);
    if (note?.workoutId === workoutId)
      p.own('notesById')[id] = reuseRow(p.next.notesById[id], note);
    else if (id in p.next.notesById) Reflect.deleteProperty(p.own('notesById'), id);
  }
};

/** A dirty card's list: its previous ids and the touched sets now on it, by number. */
const reorderSets = (p: Patch) => {
  const { setsById } = p.next;
  for (const cardId of p.dirtyCards) {
    if (!(cardId in p.next.cardsById)) continue;
    const candidates = new Set([...(p.next.setIdsByCard[cardId] ?? []), ...p.touchedSets]);
    const sets = [...candidates]
      .map((id) => setsById[id])
      .filter((set) => set?.workoutExerciseId === cardId);
    const ids = sameIds(p.next.setIdsByCard[cardId], setOrder(sets.filter((s) => s !== undefined)));
    if (ids !== p.next.setIdsByCard[cardId]) p.own('setIdsByCard')[cardId] = ids;
  }
};

/** Exercise infos when cards, library rows or history changed; unused ones are dropped. */
const refreshInfos = (
  model: PhoneReadModel,
  p: Patch,
  workoutId: string,
  exercises: readonly string[],
) => {
  if (!p.cardsChanged && !p.history && exercises.length === 0) return;
  const infos = p.next.exerciseInfo;
  const used = [...new Set(Object.values(p.next.cardsById).map((card) => card.exerciseId))];
  const merges = exercises.length === 0 ? [] : model.getRowsByIds(T.UserExercises, exercises);
  const affected = used.filter(
    (key) =>
      p.history ||
      !(key in infos) ||
      exercises.includes(key) ||
      infos[key]?.aliases.some(
        (id) => exercises.includes(id) || merges.some((m) => m.mergedInto === id),
      ),
  );
  const fresh =
    affected.length === 0 ? {} : exerciseInfosOf(model, workoutId, affected, infos, p.history);
  for (const key of affected) {
    const info = fresh[key];
    if (info === undefined) Reflect.deleteProperty(p.own('exerciseInfo'), key);
    else if (info !== infos[key]) p.own('exerciseInfo')[key] = info;
  }
  for (const key of Object.keys(p.next.exerciseInfo)) {
    if (!used.includes(key)) Reflect.deleteProperty(p.own('exerciseInfo'), key);
  }
};
