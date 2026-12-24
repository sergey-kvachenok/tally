import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useCallback, useState } from 'react';

import { showDone } from '@/lib/store/show-message';

import { showEverything } from '../hooks/library-ui-store';
import { GroupsOrder } from './groups-order';
import { LibraryMain } from './library-main';

const MODE = { Fresh: 'fresh', Order: 'order', AfterOrder: 'after_order' } as const;
type Mode = (typeof MODE)[keyof typeof MODE];

/** The «Библиотека» tab: its main screen, or the mode «Порядок» in its place (requirements «4.1а»). */
export const LibraryScreen = () => {
  const [mode, setMode] = useState<Mode>(MODE.Fresh);
  const startOrder = useCallback(() => {
    showEverything();
    setMode(MODE.Order);
  }, []);
  const endOrder = useCallback(() => {
    setMode(MODE.AfterOrder);
  }, []);
  const finishOrder = useCallback(() => {
    endOrder();
    showDone({ key: MESSAGE_KEY.ToastGroupsOrdered });
  }, [endOrder]);
  if (mode === MODE.Order) return <GroupsOrder onDone={finishOrder} onLeave={endOrder} />;
  return <LibraryMain isAfterOrder={mode === MODE.AfterOrder} onOrder={startOrder} />;
};
