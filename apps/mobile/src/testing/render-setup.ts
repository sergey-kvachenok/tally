import { JSDOM } from 'jsdom';
import { vi } from 'vitest';

// Render tests run the real components through react-native-web in jsdom. Native-only modules
// are replaced by inert stand-ins that count what they hand out (leak tests read the counts).

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
const globals = globalThis as unknown as Record<string, unknown>;
const win = dom.window as unknown as Record<string, unknown>;
// Every browser global node lacks (document, ShadowRoot, …); node's own ones stay.
for (const key of Object.getOwnPropertyNames(win)) {
  if (key in globals || key === 'localStorage' || key === 'sessionStorage') continue;
  globals[key] = win[key];
}
globals.window = dom.window;
win.matchMedia ??= () => ({
  matches: false,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});
globals.matchMedia = win.matchMedia;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

// A mounted component is on a focused screen; it loses the focus when it unmounts.
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return {
    useFocusEffect: (effect: () => () => void) => {
      useEffect(effect, [effect]);
    },
    router: {
      back: vi.fn(),
      replace: vi.fn(),
      push: vi.fn(),
      dismissTo: vi.fn(),
      canGoBack: vi.fn(() => false),
    },
    useNavigation: () => ({ getParent: () => undefined }),
    Redirect: () => null,
  };
});
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'ru' }] }));
vi.mock('expo-network', () => ({
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock('react-native-gesture-handler', () => import('./gesture-handler'));
// The drawing itself is proved by the screenshots; here an icon is an empty element.
vi.mock('react-native-svg', () => ({
  default: () => null,
  Circle: () => null,
  Path: () => null,
  Rect: () => null,
}));
