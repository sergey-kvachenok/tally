import type { ReactNode } from 'react';

import { Card } from './card';
import { Section } from './section';

type Props = { readonly title: string; readonly children: ReactNode };

/** A section whose rows are in one bordered card. */
export const RowGroup = ({ title, children }: Props) => (
  <Section title={title}>
    <Card>{children}</Card>
  </Section>
);
