// Metro: Expo's defaults plus Sentry's debug ids, so source maps uploaded from EAS Build and
// `eas update` match the bundles phones run (docs/knowledge-map/decisions/platform.md).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro loads CommonJS config
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
