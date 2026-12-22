import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { TAB, type Tab } from '@tally/shared/model';

/** Each tab's name: its label in the tab bar and its screen's title. */
export const TAB_TITLE: Readonly<Record<Tab, MessageKey>> = {
  [TAB.Today]: MESSAGE_KEY.TabToday,
  [TAB.Program]: MESSAGE_KEY.TabProgram,
  [TAB.Library]: MESSAGE_KEY.TabLibrary,
  [TAB.Progress]: MESSAGE_KEY.TabProgress,
  [TAB.Settings]: MESSAGE_KEY.TabSettings,
};
