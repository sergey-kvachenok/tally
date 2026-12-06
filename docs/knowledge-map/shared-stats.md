# shared-stats — `packages/shared/src/stats`

| Symbol                                        | File                       | Purpose                                                             | Notes                                |
| --------------------------------------------- | -------------------------- | ------------------------------------------------------------------- | ------------------------------------ |
| `estimateOneRepMax`                           | `src/stats/one-rep-max.ts` | Epley estimated 1RM; null outside 1..12 reps or non-positive weight | SQL view must use the same constants |
| `EPLEY_REPS_DIVISOR` / `ONE_REP_MAX_MAX_REPS` | `src/stats/one-rep-max.ts` | Formula constants (30, 12)                                          |                                      |
