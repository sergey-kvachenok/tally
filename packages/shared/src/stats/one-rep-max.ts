// Estimated one-repetition maximum (Epley). The SQL view in supabase/ uses the same formula;
// supabase/tests/stats-views.test.ts asserts both agree.

export const EPLEY_REPS_DIVISOR = 30;
export const ONE_REP_MAX_MAX_REPS = 12;

export const estimateOneRepMax = (weightKg: number, reps: number): number | null => {
  if (weightKg <= 0 || reps <= 0 || reps > ONE_REP_MAX_MAX_REPS) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / EPLEY_REPS_DIVISOR);
};
