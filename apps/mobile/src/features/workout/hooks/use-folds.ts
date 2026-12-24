import type { GroupKey } from '@tally/shared/model';
import { useCallback, useState } from 'react';

/** Which groups of a list are unfolded: none at first, and any number of them (requirements 5.5). */
export const useFolds = (all: readonly GroupKey[]) => {
  const [open, setOpen] = useState<ReadonlySet<GroupKey>>(new Set());
  const isAllOpen = all.every((key) => open.has(key));
  const toggle = useCallback((key: GroupKey) => {
    setOpen((now) => new Set(now.has(key) ? [...now].filter((one) => one !== key) : [...now, key]));
  }, []);
  return {
    isOpen: (key: GroupKey): boolean => open.has(key),
    isAllOpen,
    toggle,
    toggleAll: (): void => {
      setOpen(new Set(isAllOpen ? [] : all));
    },
  };
};
