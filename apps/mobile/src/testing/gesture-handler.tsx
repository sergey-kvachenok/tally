import { type ReactNode, type TouchEvent, useRef } from 'react';
import type {
  GestureTouchEvent,
  PanGestureConfig,
  PanGestureEvent,
} from 'react-native-gesture-handler';

/**
 * Tests only: the pan of react-native-gesture-handler over the touches of the page, one finger and no least
 * distance, told in the order Android's PanGestureHandler tells it. Who gets a touch that a list would
 * scroll by is decided on the phone: only a device shows it.
 */

type Pan = { readonly config: PanGestureConfig };
type Phase = 'idle' | 'began' | 'active';

const eventOf = ({ changedTouches }: TouchEvent): PanGestureEvent => {
  const { pageX = 0, pageY = 0 } = changedTouches[0] ?? {};
  return { absoluteX: pageX, absoluteY: pageY } as PanGestureEvent;
};

export const usePanGesture = (config: PanGestureConfig): Pan => ({ config });

export const GestureDetector = ({
  gesture: { config },
  children,
}: {
  readonly gesture: Pan;
  readonly children: ReactNode;
}) => {
  const phase = useRef<Phase>('idle');
  const finish = (event: TouchEvent, canceled: boolean) => {
    if (phase.current === 'idle') return;
    phase.current = 'idle';
    config.onFinalize?.({ ...eventOf(event), canceled });
  };
  return (
    <div
      style={{ display: 'contents' }}
      onTouchStart={(event) => {
        if (event.touches.length > 1) {
          finish(event, true);
          return;
        }
        phase.current = 'began';
        config.onBegin?.(eventOf(event));
      }}
      onTouchMove={(event) => {
        if (phase.current === 'idle') return;
        phase.current = 'active';
        if (typeof config.onUpdate === 'function') config.onUpdate(eventOf(event) as never);
      }}
      onTouchEnd={(event) => {
        if (phase.current === 'idle') return;
        const { absoluteX, absoluteY } = eventOf(event);
        const changedTouches = [{ id: 0, x: absoluteX, y: absoluteY, absoluteX, absoluteY }];
        config.onTouchesUp?.({ changedTouches } as unknown as GestureTouchEvent);
        // A finger that never moved is no pan: it fails.
        finish(event, phase.current !== 'active');
      }}
      onTouchCancel={(event) => {
        finish(event, true);
      }}
    >
      {children}
    </div>
  );
};
