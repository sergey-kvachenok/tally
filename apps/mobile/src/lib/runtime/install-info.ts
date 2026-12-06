import { DEVICE_PLATFORM, type DevicePlatform } from '@tally/shared/model';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { InstallInfo } from '../sync/device-registration';

// The devices row columns the app can know without extra native modules: the OS from
// react-native and the version from app.config.ts (expo-constants).

const PLATFORMS: readonly DevicePlatform[] = Object.values(DEVICE_PLATFORM);

const platformOf = (os: string): DevicePlatform | null =>
  PLATFORMS.find((platform) => platform === os) ?? null;

export const readInstallInfo = (): InstallInfo => ({
  platform: platformOf(Platform.OS),
  appVersion: Constants.expoConfig?.version ?? null,
});
