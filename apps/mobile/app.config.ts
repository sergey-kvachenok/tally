import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { ICON_FILE, ICONS_DIR, logoColors } from './app-icons.ts';

// Two apps on one phone: APP_ENV selects applicationId, name and update channel.
// Secrets never live here; EXPO_PUBLIC_* come from .env locally and EAS Secrets in CI.
const APP_ENV = process.env.APP_ENV === 'prod' ? 'prod' : 'dev';

// Filled once by `eas init` (docs/setup.md). Empty until then; EAS Update needs it.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID ?? '';

// Sentry: the config plugin wires source-map upload into EAS Build. Org, project and the auth
// token come only from the build environment (EAS environment variables, GitHub Secrets):
// SENTRY_ORG, SENTRY_PROJECT, SENTRY_AUTH_TOKEN. Without the token the upload is skipped.
const SENTRY_PLUGIN = {
  url: 'https://sentry.io/',
  ...(process.env.SENTRY_ORG ? { organization: process.env.SENTRY_ORG } : {}),
  ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
  disableAutoUpload: !process.env.SENTRY_AUTH_TOKEN,
};

const APP = {
  dev: { name: 'Tally Dev', applicationId: 'app.tally.dev', scheme: 'tally-dev', channel: 'dev' },
  prod: { name: 'Tally', applicationId: 'app.tally', scheme: 'tally', channel: 'prod' },
}[APP_ENV];

// The icon files `pnpm icons` renders from the logo; both apps use the same ones.
const iconPath = (file: string): string => `./${ICONS_DIR}/${file}`;
const ICON = iconPath(ICON_FILE.icon);

const FONTS = [
  './assets/fonts/Onest_500Medium.ttf',
  './assets/fonts/Onest_600SemiBold.ttf',
  './assets/fonts/Onest_700Bold.ttf',
  './assets/fonts/Onest_800ExtraBold.ttf',
  './assets/fonts/Manrope_500Medium.ttf',
  './assets/fonts/Manrope_600SemiBold.ttf',
  './assets/fonts/Manrope_700Bold.ttf',
  './assets/fonts/Manrope_800ExtraBold.ttf',
  './assets/fonts/IBMPlexSans_400Regular.ttf',
  './assets/fonts/IBMPlexSans_500Medium.ttf',
  './assets/fonts/IBMPlexSans_600SemiBold.ttf',
  './assets/fonts/IBMPlexSans_700Bold.ttf',
  './assets/fonts/IBMPlexMono_500Medium.ttf',
  './assets/fonts/IBMPlexMono_600SemiBold.ttf',
  './assets/fonts/IBMPlexMono_700Bold.ttf',
  './assets/fonts/GolosText_400Regular.ttf',
  './assets/fonts/GolosText_500Medium.ttf',
  './assets/fonts/GolosText_600SemiBold.ttf',
  './assets/fonts/GolosText_700Bold.ttf',
  './assets/fonts/Unbounded_500Medium.ttf',
  './assets/fonts/Unbounded_600SemiBold.ttf',
  './assets/fonts/Unbounded_700Bold.ttf',
];

// eslint-disable-next-line no-restricted-exports -- Expo reads the default export
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP.name,
  slug: 'tally',
  scheme: APP.scheme,
  version: '0.1.0',
  orientation: 'portrait',
  icon: ICON,
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    ...(EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } : {}),
    requestHeaders: { 'expo-channel-name': APP.channel },
    fallbackToCacheTimeout: 0,
  },
  android: {
    package: APP.applicationId,
    adaptiveIcon: {
      foregroundImage: iconPath(ICON_FILE.adaptiveForeground),
      monochromeImage: iconPath(ICON_FILE.adaptiveMonochrome),
      // The adaptive foreground sits on the logo's own ground, read from the logo.
      backgroundColor: logoColors(
        readFileSync(join(projectRoot, ICONS_DIR, ICON_FILE.logo), 'utf8'),
      ).ground,
    },
    predictiveBackGestureEnabled: true,
  },
  ios: {
    bundleIdentifier: APP.applicationId,
    supportsTablet: false,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-localization',
    'expo-updates',
    [
      'expo-splash-screen',
      { image: ICON, imageWidth: 160, resizeMode: 'contain', backgroundColor: '#FFFFFF' },
    ],
    ['expo-font', { fonts: FONTS }],
    ['@sentry/react-native/expo', SENTRY_PLUGIN],
  ],
  // Web is only the screen preview target (scripts/screenshots.mjs): one page, any path.
  web: { output: 'single', bundler: 'metro' },
  experiments: { typedRoutes: true },
  extra: {
    appEnv: APP_ENV,
    eas: { projectId: EAS_PROJECT_ID },
  },
});
