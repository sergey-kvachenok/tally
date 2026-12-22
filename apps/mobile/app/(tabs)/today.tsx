import { TAB } from '@tally/shared/model';

import { RefusedPlaque } from '@/components/refused-plaque';
import { StubScreen } from '@/components/stub-screen';

export default function TabTodayScreen() {
  return (
    <StubScreen tab={TAB.Today}>
      <RefusedPlaque isFirstOnScreen />
    </StubScreen>
  );
}
