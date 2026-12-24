/** `keys` after a drag: `key` stands before `before`, or last when that is null. */
export const draggedBefore = <Key extends string>(
  keys: readonly Key[],
  key: Key,
  before: Key | null,
): readonly Key[] => {
  const others = keys.filter((other) => other !== key);
  const at = before === null ? others.length : others.indexOf(before);
  return [...others.slice(0, at), key, ...others.slice(at)];
};
