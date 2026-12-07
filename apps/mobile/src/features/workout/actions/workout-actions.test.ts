import { COMMAND_SOURCE } from '@tally/shared/commands';
import { runInverses } from '@/lib/store/dispatch-group';
import { COMMAND_KIND } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { describe, expect, it } from 'vitest';

import { cardsOf, notesOf, setsOf } from '@/lib/store/views';

import { createWorkoutFixture } from '../testing/workout-fixture';
import { activeRowNow } from './active-row';
import { ROW_FIELD } from './row-values';

const K = COMMAND_KIND;

const setup = (size = {}) => {
  const f = createWorkoutFixture(size);
  const state = () => f.h.store.getState();
  const sets = (i: number) => setsOf(state(), f.cardId(i));
  const active = () => activeRowNow(state())?.set.id;
  return { ...f, state, sets, active };
};

describe('workout gestures over dispatch', () => {
  it('"✓" on an empty row records last time as the fact in one touch and moves on', () => {
    const f = setup();
    expect(f.actions.check()?.ok).toBe(true);
    expect(f.sets(0)[0]).toMatchObject({
      status: 'done',
      weightKg: 100,
      reps: 10,
      inputUnit: 'kg',
    });
    expect(f.active()).toBe(f.setId(0, 1));
    expect(f.played).toContain('medium');
  });

  it('a typed value goes through SetDraft; null brings the placeholder back', () => {
    const f = setup();
    f.actions.setValue(ROW_FIELD.Weight, 102.5);
    f.actions.setValue(ROW_FIELD.Reps, 8);
    expect(f.state().draft).toMatchObject({ weightKg: 102.5, inputValue: 102.5, reps: 8 });
    f.actions.setValue(ROW_FIELD.Reps, null);
    expect(f.state().draft).toMatchObject({ reps: null });
    f.actions.setValue(ROW_FIELD.Reps, 8);
    f.actions.check();
    expect(f.sets(0)[0]).toMatchObject({ weightKg: 102.5, reps: 8 });
    expect(activeRowNow(f.state())?.placeholder).toMatchObject({ weightKg: 102.5, reps: 8 });
  });

  it('"✓" refuses a row with nothing to record (no value, no placeholder)', () => {
    const f = setup({ history: 0 });
    expect(f.actions.check()).toBeNull();
    expect(f.sets(0)[0]?.status).toBe('pending');
  });

  it('the first work "✓" in a later card lifts it and names it in the toast', () => {
    const f = setup({ cards: 3 });
    f.actions.activate({ cardId: f.cardId(2), setId: f.setId(2, 0) });
    f.actions.check();
    expect(f.state().cardIds).toEqual([f.cardId(2), f.cardId(0), f.cardId(1)]);
    expect(f.h.toasts.getState().current?.message).toMatchObject({
      key: MESSAGE_KEY.ToastReorderExerciseAutoNamed,
    });
  });

  it('one toast for the first "✓" and its lift; its Undo takes back both', () => {
    const f = setup({ cards: 3 });
    f.actions.activate({ cardId: f.cardId(2), setId: f.setId(2, 0) });
    f.actions.check();
    const toast = f.h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected one undo toast');
    expect(toast.inverses.map((i) => i.kind)).toEqual(['ReorderExercise', 'UnlogSet']);
    expect(runInverses(f.h.dispatch, toast.inverses, COMMAND_SOURCE.Ui, f.h.gesture)).toBe(true);
    expect(f.state().cardIds).toEqual([f.cardId(0), f.cardId(1), f.cardId(2)]);
    expect(f.sets(2)[0]?.status).toBe('pending');
  });

  it('a timed set: the first "✓" starts the stopwatch, the second records the time', () => {
    const f = setup({ timed: true });
    f.actions.activate({ cardId: f.cardId(1), setId: f.setId(1, 0) });
    f.actions.check();
    expect(f.sets(1)[0]?.status).toBe('pending');
    expect(f.sets(1)[0]?.startedAt).not.toBeNull();
    f.actions.check();
    expect(f.sets(1)[0]?.status).toBe('done');
    expect(f.sets(1)[0]?.seconds).toBeGreaterThanOrEqual(1);
  });

  it('light, short sets before the heaviest become warm-ups automatically', () => {
    const f = setup();
    f.actions.setValue(ROW_FIELD.Weight, 60);
    f.actions.setValue(ROW_FIELD.Reps, 5);
    f.actions.check();
    f.actions.check();
    f.actions.setValue(ROW_FIELD.Weight, 100);
    f.actions.setValue(ROW_FIELD.Reps, 8);
    f.actions.check();
    expect(f.sets(0).map((s) => s.setType)).toEqual(['warmup', 'warmup', 'work']);
  });

  it('leaving a card marks nothing; fixing a done set elsewhere returns to the row left', () => {
    const f = setup();
    f.actions.check();
    f.actions.activate({ cardId: f.cardId(1), setId: f.setId(1, 0) });
    expect(f.sets(0).map((s) => s.status)).toEqual(['done', 'pending', 'pending']);
    f.actions.activate({ cardId: f.cardId(0), setId: f.setId(0, 0) });
    f.actions.setValue(ROW_FIELD.Reps, 9);
    expect(f.actions.check()?.ok).toBe(true);
    expect(f.sets(0)[0]?.reps).toBe(9);
    expect(f.active()).toBe(f.setId(1, 0));
  });

  it('"Replace" on a card with done sets keeps them and offers one undo of both commands', () => {
    const f = setup();
    f.actions.check();
    const results = f.actions.replace(f.cardId(0), { kind: 'create', name: 'Dips' });
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    expect(cardsOf(f.state())).toHaveLength(3);
    expect(f.sets(0).map((s) => s.status)).toEqual(['done', 'not_done', 'not_done']);
    const toast = f.h.toasts.getState().current;
    expect(toast?.kind === 'undo' && toast.inverses.map((i) => i.kind)).toEqual([
      K.MarkSetsPending,
      K.RemoveExercise,
    ]);
  });

  it('a note is added, edited and deleted from the same text field', () => {
    const f = setup();
    f.actions.saveNote(f.cardId(0), 'Seat 4');
    f.actions.saveNote(f.cardId(0), 'Seat 5');
    expect(notesOf(f.state()).map((n) => n.text)).toEqual(['Seat 5']);
    f.actions.saveNote(f.cardId(0), '  ');
    expect(notesOf(f.state())).toEqual([]);
  });
});
