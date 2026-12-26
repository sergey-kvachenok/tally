/** What the sides of a touch zone may take; a side that is not named takes at most its half. */
export type TouchRoom = {
  readonly top?: number;
  readonly bottom?: number;
};

/**
 * How far a touch zone grows over and under a drawn control that is `missing` dp lower than it. Each side
 * takes a half; what one side has no room for goes to the other, if that one is said to have room for it.
 */
export const touchGrowth = (
  missing: number,
  room: TouchRoom,
): { readonly top: number; readonly bottom: number } => {
  const half = missing / 2;
  const { top = half, bottom = half } = room;
  return {
    top: Math.min(top, missing - Math.min(half, bottom)),
    bottom: Math.min(bottom, missing - Math.min(half, top)),
  };
};
