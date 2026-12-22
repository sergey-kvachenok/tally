import { TIMER_SIGNAL, type UserSettings } from '@tally/shared/model';
import {
  type AudioPlayer,
  type AudioStatus,
  createAudioPlayer,
  setAudioModeAsync,
} from 'expo-audio';
import { Vibration } from 'react-native';

import { APP_ERROR_KIND } from '@/lib/errors/constants';
import { reportError } from '@/lib/errors/error-sink';

// The example of requirements 8 «Сигнал таймера»: the signal of a start, once, when it is chosen.

/** One long vibration. iOS has one length of its own and ignores this one. */
const LONG_VIBRATION_MS = 300;

// Made on the first use and kept: choosing the sound again plays the same player from its start.
let player: AudioPlayer | null = null;

/**
 * The music the user listens to goes on. Android asks for no audio focus then; its own default,
 * unlike the documented one, takes the focus and pauses the music.
 */
const OVER_OTHER_AUDIO = {
  interruptionMode: 'mixWithOthers',
  playsInSilentMode: true,
  shouldPlayInBackground: false,
} as const;

const FAILURE = 'the example sound did not play';

/** Lets a failed player go: the next choice makes a new one. False when it had gone already. */
const drop = (failed: AudioPlayer): boolean => {
  if (failed !== player) return false;
  player = null;
  failed.remove();
  return true;
};

const makePlayer = (): AudioPlayer => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves static asset requires
  const made = createAudioPlayer(require('../../../../assets/sounds/signal-start.wav') as number);
  // Android tells of a playback failure here and throws nothing.
  made.addListener('playbackStatusUpdate', ({ error }: AudioStatus) => {
    if (typeof error === 'string' && drop(made))
      reportError(APP_ERROR_KIND.Signal, `${FAILURE}: ${error}`);
  });
  return made;
};

const playSound = async (): Promise<void> => {
  try {
    await setAudioModeAsync(OVER_OTHER_AUDIO);
    const isKept = player !== null;
    const used = player ?? makePlayer();
    player = used;
    if (isKept) await used.seekTo(0);
    // A failure told meanwhile has dropped it, and is reported.
    if (used === player) used.play();
  } catch (error) {
    if (player !== null) drop(player);
    reportError(APP_ERROR_KIND.Signal, FAILURE, error);
  }
};

/** Plays the chosen signal once. A phone that cannot play it keeps the choice; it is reported. */
export const playSignalExample = (signal: UserSettings['timerSignal']): void => {
  if (signal === TIMER_SIGNAL.Vibration) Vibration.vibrate(LONG_VIBRATION_MS);
  else void playSound();
};
