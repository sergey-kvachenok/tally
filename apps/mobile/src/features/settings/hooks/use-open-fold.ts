import { useCallback, useState } from 'react';

/** Which one folded row of a screen is open: opening one folds the other. */
export type OpenFold<T extends string> = {
  readonly open: T | null;
  readonly toggle: (row: T) => void;
  readonly fold: () => void;
};

export const useOpenFold = <T extends string>(): OpenFold<T> => {
  const [open, setOpen] = useState<T | null>(null);
  const toggle = useCallback((row: T) => {
    setOpen((current) => (current === row ? null : row));
  }, []);
  const fold = useCallback(() => {
    setOpen(null);
  }, []);
  return { open, toggle, fold };
};
