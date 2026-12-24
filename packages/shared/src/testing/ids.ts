// Deterministic ids for tests and fixtures: valid UUID v4 shapes built from a number, so a
// failing test names the same row every run. Never Math.random().

const UUID_PREFIX = '00000000-0000-4000-8000-';
const UUID_TAIL_LENGTH = 12;

/** testUuid(1) === '00000000-0000-4000-8000-000000000001'. */
export const testUuid = (n: number): string =>
  `${UUID_PREFIX}${n.toString(16).padStart(UUID_TAIL_LENGTH, '0')}`;

/** Named ids the factories use by default; tests pick other numbers from 100 up. */
export const TEST_ID = {
  User: testUuid(1),
  OtherUser: testUuid(2),
  Device: testUuid(3),
  Command: testUuid(50),
  OwnGroup: testUuid(40),
  GroupPlace: testUuid(41),
  ArchivedGroup: testUuid(42),
  Exercise: testUuid(60),
  ExerciseSet: testUuid(70),
  ExerciseEdits: testUuid(80),
  ExerciseEditSet: testUuid(90),
  ArchivedExercise: testUuid(95),
  Workout: testUuid(20),
  WorkoutExercise: testUuid(21),
  WorkoutSet: testUuid(22),
} as const;
