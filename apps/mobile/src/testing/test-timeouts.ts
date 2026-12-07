// Tests only: the timeout of a test over a large fixture or many mounts. Its run time follows
// the machine's load, so the limit is far above a normal run: a busy machine never fails it, a
// real hang still does. A test that asserts counts or state never asserts time.
export const SLOW_TEST_TIMEOUT_MS = 120_000;
