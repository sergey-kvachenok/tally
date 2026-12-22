import { TIMER_SIGNAL, type UserSettings } from '@tally/shared/model';
import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

import { APP_ERROR_KIND } from '@/lib/errors/constants';
import { reportError } from '@/lib/errors/error-sink';

// The example of requirements 8 «Сигнал таймера»: the signal of a start, once, when it is chosen.

/** One long vibration. iOS has one length of its own and ignores this one. */
const LONG_VIBRATION_MS = 300;

// Made on the first use and kept: choosing the sound again plays the same player from its start.
let player: AudioPlayer | null = null;

const playSound = async (): Promise<void> => {
  if (player === null) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves static asset requires
    player = createAudioPlayer(require('../../../../assets/sounds/signal-start.wav') as number);
  } else await player.seekTo(0);
  player.play();
};

/** Plays the chosen signal once. A phone that cannot play it keeps the choice; it is reported. */
export const playSignalExample = (signal: UserSettings['timerSignal']): void => {
  if (signal === TIMER_SIGNAL.Vibration) {
    Vibration.vibrate(LONG_VIBRATION_MS);
    return;
  }
  playSound().catch((error: unknown) => {
    reportError(APP_ERROR_KIND.Signal, 'the example sound did not play', error);
  });
};
