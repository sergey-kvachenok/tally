import { UiText } from './ui-text';

type Props = { readonly children: string };

/** The upper-case name over a part of a screen or of a list. */
export const SectionTitle = ({ children }: Props) => (
  <UiText
    size="overline"
    weight="bold"
    tone="textSecondary"
    heading
    style={{ textTransform: 'uppercase' }}
  >
    {children}
  </UiText>
);
