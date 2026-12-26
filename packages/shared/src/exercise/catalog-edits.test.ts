import { describe, expect, it } from 'vitest';

import type { ExerciseFields } from '../model/exercise';
import { type CatalogEdits, NO_CATALOG_EDITS } from '../model/exercise-edits';
import type { CatalogEntry } from '../model/table-shape/catalog-tables';
import { testUuid } from '../testing/ids';
import {
  catalogEditsOf,
  catalogFields,
  exerciseAsEdited,
  hasCatalogEdits,
  openedAsEdited,
  resetEdits,
} from './catalog-edits';
import { withStepChange, withTimerMode } from './exercise-settings';
import { chosenStep } from './step-change';
import { switchType } from './exercise-form';
import { recordedForm } from './recorded-form';
import { newSet } from './set-editor';

const DEADLIFT: CatalogEntry = {
  slug: 'deadlift',
  type: 'weight_reps',
  equipment: 'barbell',
  muscleGroup: 'hamstrings',
  recordsDistance: false,
  recordsTime: false,
  recordsReps: false,
  names: { ru: 'Становая тяга', en: 'Deadlift', pl: 'Martwy ciąg' },
};
const JUMP_ROPE: CatalogEntry = {
  ...DEADLIFT,
  slug: 'jump-rope',
  type: 'cardio',
  equipment: null,
  muscleGroup: null,
  recordsTime: true,
  recordsReps: true,
  names: { ru: 'Скакалка', en: 'Jump rope', pl: 'Skakanka' },
};
const DEFAULTS = { weightUnit: 'kg', distanceUnit: 'km', defaultRestSec: 90 } as const;
const OWN_GROUP = testUuid(40);
const ONE_SET = [newSet(testUuid(70))];

type Form = ExerciseFields & { readonly sets: readonly ReturnType<typeof newSet>[] };
/** The form of `entry` opened over `before`, changed and saved: only what is edited. */
const save = (
  entry: CatalogEntry,
  change: (form: Form) => Form,
  before?: CatalogEdits,
  locale: 'ru' | 'en' = 'ru',
) => {
  const catalog = catalogFields(entry, locale);
  const form = { ...openedAsEdited(catalog, before), sets: ONE_SET };
  const { sets, ...edits } = catalogEditsOf(catalog, before, recordedForm(change(form)));
  return { edits, sets };
};
const editsOf = (...of: Parameters<typeof save>) => save(...of).edits;
const edited = (values: Partial<CatalogEdits>) => ({ ...NO_CATALOG_EDITS, ...values });
const setting = (values: Partial<Form>) => (form: Form) => ({ ...form, ...values });
const seen = (entry: CatalogEntry, edits?: CatalogEdits, locale: 'ru' | 'en' = 'ru') =>
  exerciseAsEdited(catalogFields(entry, locale), edits);

describe('an edit of a catalog exercise', () => {
  it.each([
    ['of a strength exercise', DEADLIFT],
    ['of cardio', JUMP_ROPE],
  ])('is not made by a form saved as it was opened, %s', (_name, entry) => {
    const { edits, sets } = save(entry, (form) => form);
    expect(edits).toEqual(NO_CATALOG_EDITS);
    expect(sets).toEqual([]);
    expect(hasCatalogEdits(edits, sets, false)).toBe(false);
  });

  it.each<[string, Partial<Form>, Partial<CatalogEdits>]>([
    ['the name', { name: 'Тяга' }, { name: 'Тяга' }],
    ['the group', { muscleGroup: 'glutes' }, { muscleGroup: 'glutes', changesGroup: true }],
    [
      'an own group',
      { muscleGroup: null, ownGroupId: OWN_GROUP },
      { ownGroupId: OWN_GROUP, changesGroup: true },
    ],
    ['the group taken away', { muscleGroup: null }, { changesGroup: true }],
    ['the equipment', { equipment: 'cable' }, { equipment: 'cable', changesEquipment: true }],
    ['the equipment taken away', { equipment: null }, { changesEquipment: true }],
    [
      'the own equipment',
      { equipment: null, ownEquipment: 'Трэп-гриф', usesOwnEquipment: true },
      { ownEquipment: 'Трэп-гриф', usesOwnEquipment: true, changesEquipment: true },
    ],
    ['the unit', { weightUnit: 'kg' }, { weightUnit: 'kg' }],
    ['the step', { weightStep: 5, weightStepUnit: 'kg' }, { weightStep: 5, weightStepUnit: 'kg' }],
    ['the rest', { restSec: 0 }, { restSec: 0 }],
    ['the note', { note: 'Разный хват' }, { note: 'Разный хват' }],
  ])('of %s stores nothing else', (_name, change, stored) => {
    const { edits, sets } = save(DEADLIFT, setting(change));
    expect(edits).toEqual(edited(stored));
    expect(sets).toEqual([]);
    expect(hasCatalogEdits(edits, sets, false)).toBe(true);
    // And the exercise is seen with it.
    expect(seen(DEADLIFT, edits)).toMatchObject(change);
    // Set back, it is none.
    const back = setting(seen(DEADLIFT));
    expect(editsOf(DEADLIFT, back, edits)).toEqual(NO_CATALOG_EDITS);
  });

  it('of what cardio records, and of its unit and timer', () => {
    const edits = editsOf(
      JUMP_ROPE,
      setting({ recordsReps: false, recordsDistance: true, distanceUnit: 'mi' }),
    );
    expect(edits).toEqual(
      edited({
        recordsDistance: true,
        recordsTime: true,
        recordsReps: false,
        changesCardioFields: true,
        distanceUnit: 'mi',
      }),
    );
    expect(seen(JUMP_ROPE, edits)).toMatchObject({ recordsReps: false, recordsDistance: true });
    const timer = editsOf(JUMP_ROPE, (form) => withTimerMode(form, 'until_stopped', DEFAULTS));
    expect(timer).toEqual(edited({ timerMode: 'until_stopped' }));
    const back = editsOf(JUMP_ROPE, (form) => withTimerMode(form, 'planned', DEFAULTS), timer);
    expect(back).toEqual(NO_CATALOG_EDITS);
  });

  it('of the sets is all of them, once they are not one empty set', () => {
    const sets = [{ ...newSet(testUuid(70)), reps: 5 }, newSet(testUuid(71))];
    const saved = save(DEADLIFT, setting({ sets }));
    expect(saved).toEqual({ edits: NO_CATALOG_EDITS, sets });
    expect(hasCatalogEdits(saved.edits, saved.sets, false)).toBe(true);
    const two = [newSet(testUuid(70)), newSet(testUuid(71))];
    expect(save(DEADLIFT, setting({ sets: two })).sets).toEqual(two);
    expect(save(DEADLIFT, setting({ sets: ONE_SET })).sets).toEqual([]);
  });

  it('is not made by a reset that leaves it without a group: that one is in the archive', () => {
    const left = resetEdits(true);
    expect(left).toEqual(edited({ changesGroup: true }));
    expect(resetEdits(false)).toEqual(NO_CATALOG_EDITS);
    expect(hasCatalogEdits(left, [], true)).toBe(false);
    // Once the group is back, it is one again; so is any other beside it, and the sets.
    expect(hasCatalogEdits(left, [], false)).toBe(true);
    expect(hasCatalogEdits({ ...left, note: 'Пояс' }, [], true)).toBe(true);
    expect(hasCatalogEdits({ ...left, muscleGroup: 'glutes' }, [], true)).toBe(true);
    expect(hasCatalogEdits(left, ONE_SET, true)).toBe(true);
    expect(hasCatalogEdits(NO_CATALOG_EDITS, [], true)).toBe(false);
  });

  it('is not left by a step chosen and taken back with another equipment and the first again', () => {
    const edits = editsOf(DEADLIFT, (form) => ({
      ...withStepChange(form, chosenStep(5), 'kg'),
      weightStep: null,
    }));
    expect(edits).toEqual(NO_CATALOG_EDITS);
  });
});

describe('the type', () => {
  it('changed in the form and back brings the group back, and the equipment goes, as in any form', () => {
    const there = (form: Form) => switchType(form, 'cardio', false);
    const edits = editsOf(DEADLIFT, (form) => switchType(there(form), 'weight_reps', false));
    expect(edits).toEqual(edited({ changesEquipment: true }));
  });

  it('saved as cardio stores what it records, and the group is the catalog’s again after', () => {
    const cardio = editsOf(DEADLIFT, (form) => switchType(form, 'cardio', false));
    expect(cardio).toEqual(
      edited({
        type: 'cardio',
        recordsDistance: true,
        recordsTime: true,
        changesCardioFields: true,
      }),
    );
    expect(seen(DEADLIFT, cardio)).toMatchObject({ muscleGroup: null, equipment: null });
    const back = editsOf(DEADLIFT, (form) => switchType(form, 'weight_reps', false), cardio);
    expect(back).toEqual(edited({ changesEquipment: true }));
    expect(seen(DEADLIFT, back)).toMatchObject({ type: 'weight_reps', muscleGroup: 'hamstrings' });
  });

  it('of cardio saved as another and back records what the catalog says', () => {
    const time = editsOf(JUMP_ROPE, (form) => switchType(form, 'time', false));
    expect(time).toEqual(edited({ type: 'time' }));
    expect(seen(JUMP_ROPE, time)).toMatchObject({ recordsTime: false, recordsReps: false });
    const back = editsOf(JUMP_ROPE, (form) => switchType(form, 'cardio', false), time);
    expect(back).toEqual(NO_CATALOG_EDITS);
  });
});

describe('a change of the catalog', () => {
  const edits = editsOf(DEADLIFT, setting({ name: 'Тяга', muscleGroup: null }));
  const changed: CatalogEntry = {
    ...DEADLIFT,
    equipment: 'machine',
    muscleGroup: 'glutes',
    names: { ...DEADLIFT.names, ru: 'Классическая тяга' },
  };

  it('reaches a field that is not edited, and not one that is', () => {
    expect(seen(changed, edits)).toMatchObject({
      name: 'Тяга',
      equipment: 'machine',
      muscleGroup: null,
    });
    expect(seen(changed)).toMatchObject({ name: 'Классическая тяга', muscleGroup: 'glutes' });
  });

  it('to what the user had chosen leaves the edit after a save that does not touch it', () => {
    const glutes = editsOf(DEADLIFT, setting({ muscleGroup: 'glutes' }));
    expect(editsOf(changed, setting({ restSec: 60 }), glutes)).toEqual({
      ...glutes,
      restSec: 60,
    });
  });
});

describe('the name', () => {
  it('that is not edited follows the language, also after a save in another one', () => {
    const edits = editsOf(DEADLIFT, setting({ restSec: 60 }), undefined, 'en');
    expect(edits.name).toBeNull();
    expect(seen(DEADLIFT, edits).name).toBe('Становая тяга');
    expect(seen(DEADLIFT, edits, 'en').name).toBe('Deadlift');
  });

  it('that is edited is the same text in every language, also when it is the catalog’s of one', () => {
    const edits = editsOf(DEADLIFT, setting({ name: 'Deadlift' }));
    expect(edits.name).toBe('Deadlift');
    expect(seen(DEADLIFT, edits, 'ru').name).toBe('Deadlift');
    // A save that does not touch it, in the language whose name it is, does not lose it.
    expect(editsOf(DEADLIFT, setting({ restSec: 60 }), edits, 'en').name).toBe('Deadlift');
  });
});

describe('the edits as they are read', () => {
  it('give an exercise its own fields only, whatever else the row has', () => {
    const row = { ...edited({ note: 'х' }), id: 'x', exerciseSlug: 'y' };
    expect(Object.keys(seen(DEADLIFT, row)).sort()).toEqual(Object.keys(seen(DEADLIFT)).sort());
  });
});
