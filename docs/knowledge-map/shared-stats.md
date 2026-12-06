# shared-stats — `packages/shared/src/stats`

| Symbol                                        | File                        | Purpose                                                             | Notes                                      |
| --------------------------------------------- | --------------------------- | ------------------------------------------------------------------- | ------------------------------------------ |
| `estimateOneRepMax`                           | `src/stats/one-rep-max.ts`  | Epley estimated 1RM; null outside 1..12 reps or non-positive weight | SQL `e1rm_kg` equal (supabase/tests)       |
| `EPLEY_REPS_DIVISOR` / `ONE_REP_MAX_MAX_REPS` | `src/stats/one-rep-max.ts`  | Formula constants (30, 12)                                          |                                            |
| `setVolumeKg` / `PER_SIDE_MULTIPLIER`         | `src/stats/volume.ts`       | Volume of one work set: load × reps, doubled per side               | SQL `set_volume_kg` equal (supabase/tests) |
| `restOverrunSec`                              | `src/stats/rest-overrun.ts` | Rest beyond plan: max(actual − planned, 0), nulls as 0              | SQL generated column rest_overrun_sec      |
