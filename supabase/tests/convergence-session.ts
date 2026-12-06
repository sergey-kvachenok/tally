// The scripted offline queue of the convergence suite: a session over every server kind, with
// inverse round trips and refusals on the way, recorded on the memory model as the phone saw it.
import {
  type ApplyResult,
  COMMAND_KIND,
  type Command,
  type RefusalReason,
} from '@tally/shared/commands';
import { THEME_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  type MemoryModel,
  TEST_ID,
  addExercisePayload,
  inverseOf,
  makeCardSet,
  makeCommand,
  replacementCard,
  refusalOf,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '@tally/shared/testing';

import { CLOCK, at } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  setRef,
  startWorkoutPayload,
  uiEventPayload,
} from './command-payloads';

const K = COMMAND_KIND;
export const SESSION_ID = {
  Workout: TEST_ID.Workout,
  OtherWorkout: testUuid(11),
  Card2: testUuid(22),
  Card3: testUuid(23),
  Exercise2: testUuid(32),
  Sets: [testUuid(41), testUuid(42), testUuid(43), testUuid(47), testUuid(48)],
  Notes: [testUuid(71), testUuid(72)],
} as const;
const {
  Workout: W,
  Card2: C2,
  Card3: C3,
  Exercise2: E2,
  Notes: [N1, N2],
} = SESSION_ID;
const [S1, S2, S3, S4, S5] = SESSION_ID.Sets;

/** The queue as the phone recorded it: every command with the refusal the phone saw. */
export type Queue = { commands: Command[]; refusals: Map<string, RefusalReason | null> };

export const recorder = (model: MemoryModel, queue: Queue) => {
  const record = (command: Command): ApplyResult => {
    const result = model.execute(command, CLOCK);
    queue.commands.push(command);
    queue.refusals.set(command.commandId, refusalOf(result));
    return result;
  };
  const undo = (result: ApplyResult, n: number): ApplyResult => {
    const inverse = inverseOf(result, at(n));
    if (inverse === null) throw new Error('the scripted command has no inverse');
    return record(inverse);
  };
  return { record, undo };
};

/** The workout core of S2 on card C: sets, log, edit, delete, claim. */
const recordSetCore = (model: MemoryModel, queue: Queue) => {
  const { record, undo } = recorder(model, queue);
  record(makeCommand(K.AddExercise, addExercisePayload(TEST_ID.Card, 0), at(101)));
  record(makeCommand(K.AddSet, addSetPayload(S1, 1), at(102)));
  record(makeCommand(K.AddSet, addSetPayload(S2, 2), at(103)));
  record(makeCommand(K.AddSet, addSetPayload(S3, 3), at(104)));
  record(makeCommand(K.StartSet, { ...setRef(S1), startedAt: testIsoAt(105) }, at(105)));
  const settings = { displayUnit: WEIGHT_UNIT.Lb, theme: THEME_NAME.Night };
  const settingsResult = record(makeCommand(K.UpdateSettings, settings, at(106)));
  undo(record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(130)), at(130))), 132);
  const heavier = {
    weightKg: 102.5,
    rpe: 8.5,
    inputUnit: WEIGHT_UNIT.Lb,
    inputValue: 226,
    actualRestSec: 150,
  };
  record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(140), heavier), at(140)));
  const edit = record(
    makeCommand(K.EditSet, { ...setRef(S1), reps: 6, weightKg: 102.25 }, at(141)),
  );
  record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(142)), at(142)));
  undo(record(makeCommand(K.DeleteSet, setRef(S2), at(150))), 152);
  record(makeCommand(K.DeleteSet, setRef(S3), at(153)));
  record(makeCommand(K.LogUiEvent, uiEventPayload(testUuid(60), 154), at(154)));
  const claim = { workoutId: W, activeDeviceId: TEST_ID.OtherDevice };
  undo(record(makeCommand(K.ClaimWorkout, claim, at(160))), 162);
  record(makeCommand(K.LogSet, logSetPayload(S2, testIsoAt(170)), at(170)));
  return { settingsResult, edit };
};

/** The feed of S3: library, cards, set flags and notes. */
const recordFeed = (model: MemoryModel, queue: Queue) => {
  const { record, undo } = recorder(model, queue);
  record(makeCommand(K.UpsertExercise, upsertExercisePayload(E2), at(171)));
  undo(
    record(makeCommand(K.UpsertExercise, upsertExercisePayload(E2, { stepKg: 1 }), at(172))),
    173,
  );
  const c2 = addExercisePayload(C2, 1, { sets: [makeCardSet({ id: S4, workoutExerciseId: C2 })] });
  record(makeCommand(K.AddExercise, c2, at(174)));
  record(makeCommand(K.AddExercise, addExercisePayload(C3, 0, { exerciseId: E2 }), at(175)));
  const order = { workoutId: W, order: [TEST_ID.Card, C2, C3], source: 'manual' as const };
  undo(record(makeCommand(K.ReorderExercise, order, at(176))), 177);
  const replace = {
    workoutExerciseId: C2,
    card: replacementCard(testUuid(52), E2, [makeCardSet({ id: S5 })]),
  };
  undo(record(makeCommand(K.ReplaceExercise, replace, at(178))), 179);
  const skip = { workoutExerciseId: C3, reason: null, skippedAt: testIsoAt(180) };
  record(makeCommand(K.SkipExercise, skip, at(180)));
  undo(record(makeCommand(K.SkipExercise, { ...skip, reason: 'busy' }, at(181))), 182);
  undo(record(makeCommand(K.UnskipExercise, { workoutExerciseId: C3 }, at(183))), 184);
  const marks = { workoutExerciseId: C2, setIds: [S4] };
  undo(record(makeCommand(K.MarkSetsNotDone, marks, at(185))), 186);
  record(makeCommand(K.MarkSetsNotDone, marks, at(187)));
  record(
    makeCommand(K.SetSetType, { ...setRef(S1), setType: 'warmup', typeSource: 'manual' }, at(188)),
  );
  undo(record(makeCommand(K.SetRpe, { ...setRef(S1), rpe: 8 }, at(189))), 190);
  const note = { noteId: N1, workoutId: W, workoutExerciseId: null, text: 'Good day' };
  record(makeCommand(K.AddNote, note, at(191)));
  record(
    makeCommand(K.AddNote, { ...note, noteId: N2, workoutExerciseId: C2, text: 'Seat 4' }, at(192)),
  );
  undo(record(makeCommand(K.EditNote, { noteId: N1, text: 'Great day' }, at(193))), 194);
  undo(record(makeCommand(K.DeleteNote, { noteId: N2 }, at(195))), 196);
  undo(record(makeCommand(K.RemoveExercise, { workoutExerciseId: C2 }, at(197))), 198);
  record(makeCommand(K.EditWorkout, { workoutId: W, displayUnit: WEIGHT_UNIT.Lb }, at(199)));
};

/** The whole session after StartWorkout at 100. */
export const recordSession = (model: MemoryModel, queue: Queue): void => {
  const { record, undo } = recorder(model, queue);
  const { settingsResult, edit } = recordSetCore(model, queue);
  recordFeed(model, queue);
  record(makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(200)), at(200)));
  record(makeCommand(K.StartSet, { ...setRef(S2), startedAt: testIsoAt(201) }, at(201)));
  record(
    makeCommand(K.EditWorkout, { workoutId: SESSION_ID.OtherWorkout, displayUnit: 'kg' }, at(202)),
  );
  undo(
    record(makeCommand(K.EditWorkout, { workoutId: W, finishedAt: testIsoAt(205) }, at(203))),
    204,
  );
  // Fixing history: card C's done sets move to a card of the other exercise, and back.
  const fix = { workoutExerciseId: TEST_ID.Card, card: replacementCard(testUuid(53), E2) };
  undo(record(makeCommand(K.ReplaceExercise, fix, at(206))), 207);
  undo(record(makeCommand(K.ReopenWorkout, { workoutId: W }, at(210))), 212);
  const start = startWorkoutPayload(SESSION_ID.OtherWorkout, testIsoAt(220));
  const second = record(makeCommand(K.StartWorkout, start, at(220)));
  const note = {
    noteId: testUuid(75),
    workoutId: SESSION_ID.OtherWorkout,
    workoutExerciseId: null,
    text: 'x',
  };
  record(makeCommand(K.AddNote, note, at(221)));
  // Discarding the workout takes its note along on both sides.
  undo(second, 222);
  undo(settingsResult, 230);
  undo(edit, 231);
};
