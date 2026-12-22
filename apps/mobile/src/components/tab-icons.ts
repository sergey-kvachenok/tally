import { TAB, type Tab } from '@tally/shared/model';

import { ICON, type IconName } from '@/components/ui';

/** Each tab's icon in the tab bar. */
export const TAB_ICON: Readonly<Record<Tab, IconName>> = {
  [TAB.Today]: ICON.Clock,
  [TAB.Program]: ICON.Lines,
  [TAB.Library]: ICON.Book,
  [TAB.Progress]: ICON.Trend,
  [TAB.Settings]: ICON.Gear,
};
