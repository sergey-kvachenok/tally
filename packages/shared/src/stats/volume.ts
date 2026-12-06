// Volume (tonnage) of one done work set. The SQL function set_volume_kg uses the same rule;
// a test in supabase/tests asserts equality on fixtures.

/** "Per side" exercises count reps per side, so the volume doubles. */
export const PER_SIDE_MULTIPLIER = 2;

export const setVolumeKg = (loadKg: number, reps: number, perSide: boolean): number =>
  loadKg * reps * (perSide ? PER_SIDE_MULTIPLIER : 1);
