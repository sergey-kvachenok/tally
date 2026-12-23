import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

/** What a section of a form says under what it holds. */
export const Hint = ({ children }: { readonly children: string }) => {
  const { theme } = useTheme();
  return (
    <UiText
      size="caption"
      tone="textSecondary"
      style={{ marginBottom: theme.layout.card.hintBottom }}
    >
      {children}
    </UiText>
  );
};
