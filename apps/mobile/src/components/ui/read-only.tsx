import { createContext, type ReactNode, useContext } from 'react';

import { useTheme } from '@/lib/theme/use-theme';

const ReadOnlyContext = createContext(false);

/**
 * A form that is only looked at: no control in it takes a tap or a text, what would add or remove is
 * not there, and the choices that were not made are pale. It still scrolls.
 */
export const ReadOnly = ({
  isReadOnly,
  children,
}: {
  readonly isReadOnly: boolean;
  readonly children: ReactNode;
}) => <ReadOnlyContext value={isReadOnly}>{children}</ReadOnlyContext>;

export const useIsReadOnly = (): boolean => useContext(ReadOnlyContext);

/** How a choice of a form is drawn, chosen or not. */
export const useChoiceOpacity = (): ((isChosen: boolean) => number) => {
  const { theme } = useTheme();
  const isReadOnly = useIsReadOnly();
  return (isChosen) => (isReadOnly && !isChosen ? theme.opacity.notChosen : 1);
};
