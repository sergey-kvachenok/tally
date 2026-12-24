import {
  type ComponentRef,
  createContext,
  type RefObject,
  useContext,
  useEffect,
  useRef,
} from 'react';
import type { View } from 'react-native';

/** Scrolls a list as little as shows the whole of what it holds. */
type Reveal = (shown: ComponentRef<typeof View>) => void;

/** Of the scroll something stands in; outside of one nothing moves. */
export const RevealContext = createContext<Reveal>(() => undefined);

/** Shows `what` whenever `key` changes, but not when the screen opens. */
export const useReveal = (
  key: string | null,
  what: RefObject<ComponentRef<typeof View> | null>,
): void => {
  const reveal = useContext(RevealContext);
  const known = useRef(key);
  useEffect(() => {
    if (known.current === key) return;
    known.current = key;
    if (what.current !== null) reveal(what.current);
  }, [key, reveal, what]);
};
