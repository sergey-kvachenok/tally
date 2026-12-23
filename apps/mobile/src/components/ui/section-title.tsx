import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = {
  readonly children: string;
  /** What is chosen in the part, after its name. */
  readonly value?: string;
};

/** The upper-case name over a part of a screen or of a list. */
export const SectionTitle = ({ children, value }: Props) => {
  const { size, line } = useTheme().theme.type.small;
  return (
    <UiText
      size="overline"
      weight="bold"
      tone="textSecondary"
      heading
      style={{ textTransform: 'uppercase' }}
    >
      {children}
      {value === undefined ? null : ' '}
      {value === undefined ? null : (
        <UiText
          size="small"
          weight="bold"
          style={{ textTransform: 'none', lineHeight: size * line }}
        >{`· ${value}`}</UiText>
      )}
    </UiText>
  );
};
