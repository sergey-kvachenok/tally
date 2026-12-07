# shared-testing — `packages/shared/src/testing`

Deterministic fixtures for every package's tests (`@tally/shared/testing`). No Math.random,
no system clock.

| Symbol                                                                                               | File                           | Purpose                                                                                    | Notes                          |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------ |
| `testUuid` / `TEST_ID`                                                                               | `src/testing/ids.ts`           | Valid UUID v4 built from a number; named default ids (user, device, workout, card, set)    | tests pick numbers ≥ 100       |
| `TEST_NOW` / `testIsoAt` / `isoAfter` / `fixedClock`                                                 | `src/testing/clock.ts`         | Fixed instant, offsets from it, a clock that always answers one time                       |                                |
| `makeWorkout` / `makeWorkoutExercise` / `makeSet` / `makeSettings` / `makeUserExercise` / `makeNote` | `src/testing/rows.ts`          | Valid rows with deterministic ids and clocks; override what the test is about              |                                |
| `makeCommand` / `inverseOf` / `TEST_ENVELOPE`                                                        | `src/testing/commands.ts`      | Typed command with a test envelope; an applied result's inverse as a command               |                                |
| `createMemoryStore` / `MemoryStore` / `MemorySeed`                                                   | `src/testing/memory-store.ts`  | Tables as maps; commit applies RowChange[] with mergeRowChange                             |                                |
| `createMemoryModel` / `MemoryModel`                                                                  | `src/testing/memory-model.ts`  | In-memory ReadModel + commit + execute; what the server convergence suite compares against | domainState() for equality     |
| `projectDomainState` / `DomainState` / `DomainRows` / `CLOCK_FIELDS` / `rowKeyOf`                    | `src/testing/domain-state.ts`  | Rows per table without clocks, timestamps ISO UTC, in key order; memory and server sides   | clocks move forward by design  |
| `roundTrip` / `RoundTrip`                                                                            | `src/testing/round-trip.ts`    | Execute a command, then its inverse 3 s later; returns state before and after              |                                |
| `createWorkoutModel` / `refusalOf` / `TEST_SET_REF` / `makePlannedSet` / `makeDoneSet`               | `src/testing/scenarios.ts`     | One workout + card + sets model; refusal of a result; planned / done set fixtures          |                                |
| `makeCardSet` / `addExercisePayload` / `upsertExercisePayload` / `replacementCard`                   | `src/testing/card-payloads.ts` | Payloads of the card and library commands for shared and server tests                      | name the ids the test is about |
| `largeWorkout` / `LargeWorkout`                                                                      | `src/testing/large-workout.ts` | AddExercise payloads of a large workout (cards × sets, notes) for envelope-size tests      | ids from 2000                  |
