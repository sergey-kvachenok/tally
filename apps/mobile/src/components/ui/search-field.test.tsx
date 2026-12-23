import { afterEach, describe, expect, it } from 'vitest';

import { TOUCH } from '@/lib/theme/tokens';
import { mount, type Mounted } from '@/testing/render-harness';

import { PART_TEST_ID } from './part-test-ids';
import { SearchField } from './search-field';

let m: Mounted;

afterEach(() => {
  m.unmount();
});

describe('SearchField', () => {
  // A zone that grew over the text would take a tap that puts the caret at its end.
  it('gives the cross its whole touch zone beside the text', () => {
    m = mount(
      <SearchField
        testID="search"
        label="Найти"
        clearLabel="Очистить"
        value="жим"
        onChangeText={() => undefined}
      />,
    );
    const cross = m.container.querySelector<HTMLElement>(
      `[data-testid="${PART_TEST_ID.clear('search')}"]`,
    );
    const { width, minHeight } = cross?.style ?? {};
    expect([width, minHeight]).toEqual([`${TOUCH.minDp}px`, `${TOUCH.minDp}px`]);
  });
});
