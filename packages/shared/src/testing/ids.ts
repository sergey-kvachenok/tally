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
  OtherDevice: testUuid(4),
  Workout: testUuid(10),
  Card: testUuid(20),
  Exercise: testUuid(30),
  Set: testUuid(40),
  Command: testUuid(50),
  Note: testUuid(70),
} as const;
