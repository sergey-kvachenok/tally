import { loadAsync } from 'expo-font';

import { APP_ERROR_KIND } from '../errors/constants';
import { reportError } from '../errors/error-sink';

// Web previews only: the theme fonts by the names the themes use (native bundles them through
// the expo-font config plugin in app.config.ts). Font names may live only in src/lib/theme.

/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves static font requires */
const WEB_FONTS: Readonly<Record<string, number>> = {
  GolosText_400Regular: require('../../../assets/fonts/GolosText_400Regular.ttf') as number,
  GolosText_500Medium: require('../../../assets/fonts/GolosText_500Medium.ttf') as number,
  GolosText_600SemiBold: require('../../../assets/fonts/GolosText_600SemiBold.ttf') as number,
  GolosText_700Bold: require('../../../assets/fonts/GolosText_700Bold.ttf') as number,
  IBMPlexMono_700Bold: require('../../../assets/fonts/IBMPlexMono_700Bold.ttf') as number,
  IBMPlexSans_400Regular: require('../../../assets/fonts/IBMPlexSans_400Regular.ttf') as number,
  IBMPlexSans_500Medium: require('../../../assets/fonts/IBMPlexSans_500Medium.ttf') as number,
  IBMPlexSans_600SemiBold: require('../../../assets/fonts/IBMPlexSans_600SemiBold.ttf') as number,
  IBMPlexSans_700Bold: require('../../../assets/fonts/IBMPlexSans_700Bold.ttf') as number,
  Manrope_500Medium: require('../../../assets/fonts/Manrope_500Medium.ttf') as number,
  Manrope_600SemiBold: require('../../../assets/fonts/Manrope_600SemiBold.ttf') as number,
  Manrope_700Bold: require('../../../assets/fonts/Manrope_700Bold.ttf') as number,
  Manrope_800ExtraBold: require('../../../assets/fonts/Manrope_800ExtraBold.ttf') as number,
  Onest_500Medium: require('../../../assets/fonts/Onest_500Medium.ttf') as number,
  Onest_600SemiBold: require('../../../assets/fonts/Onest_600SemiBold.ttf') as number,
  Onest_700Bold: require('../../../assets/fonts/Onest_700Bold.ttf') as number,
  Onest_800ExtraBold: require('../../../assets/fonts/Onest_800ExtraBold.ttf') as number,
  Unbounded_700Bold: require('../../../assets/fonts/Unbounded_700Bold.ttf') as number,
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Loads every theme font; resolves when the browser has them (or settles on failure). */
export const loadWebFonts = (): Promise<void> =>
  loadAsync(WEB_FONTS).catch((error: unknown) => {
    reportError(APP_ERROR_KIND.WebFonts, 'theme fonts did not load', error);
  });
