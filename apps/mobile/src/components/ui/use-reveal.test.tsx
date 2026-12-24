import { act, type ComponentRef, useRef, useState } from 'react';
import { View } from 'react-native';
import { expect, it, vi } from 'vitest';

import { mount } from '@/testing/render-harness';

import { RevealContext, useReveal } from './use-reveal';

it('shows the place when the turn moves, not when the screen opens and not when nothing has it', () => {
  const reveal = vi.fn();
  let turnTo: (turn: string | null) => void = () => undefined;
  const Turns = () => {
    const [turn, setTurn] = useState<string | null>('first');
    turnTo = (next) => {
      act(() => {
        setTurn(next);
      });
    };
    const place = useRef<ComponentRef<typeof View>>(null);
    useReveal(turn, place);
    return turn === null ? null : <View ref={place} testID={turn} />;
  };
  const m = mount(
    <RevealContext value={reveal}>
      <Turns />
    </RevealContext>,
  );
  expect(reveal).not.toHaveBeenCalled();
  turnTo('second');
  expect(reveal).toHaveBeenCalledTimes(1);
  turnTo(null);
  expect(reveal).toHaveBeenCalledTimes(1);
  m.unmount();
});
