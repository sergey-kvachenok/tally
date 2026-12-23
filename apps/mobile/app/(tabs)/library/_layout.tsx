import { Stack } from 'expo-router';

/** The library under every one of its screens, so that there is always a way back to it. */
export const unstable_settings = { anchor: 'index' };

/** The screens of the «Библиотека» tab; they change at once, as in the prototype. */
export default function LibraryLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'none' }} />;
}
