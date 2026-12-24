import type { Group } from '@tally/shared/exercise';

/** Whether what is drawn of a group is the same: another group's name or archive makes every group anew. */
export const isSameGroup = (a: Group, b: Group): boolean =>
  a.key === b.key && a.ownName === b.ownName && a.isArchived === b.isArchived;
