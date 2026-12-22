import { createRequire } from 'node:module';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// The adapter over a stand-in of expo-audio: what the phone does with a failure of the native
// player, which arrives as a status, not as an exception.

const native = vi.hoisted(() => {
  const make = () => {
    const listeners: ((status: { error: string | null }) => void)[] = [];
    return {
      play: vi.fn(),
      remove: vi.fn(),
      seekTo: vi.fn(() => Promise.resolve()),
      addListener: (_event: string, listener: (typeof listeners)[number]) => {
        listeners.push(listener);
      },
      tell: (error: string | null) => {
        for (const listener of listeners) listener({ error });
      },
    };
  };
  const players: ReturnType<typeof make>[] = [];
  return { make, players, reportError: vi.fn(), vibrate: vi.fn() };
});
vi.mock('react-native', () => ({ Vibration: { vibrate: native.vibrate } }));
vi.mock('expo-audio', () => ({
  createAudioPlayer: () => {
    const player = native.make();
    native.players.push(player);
    return player;
  },
}));
vi.mock('@/lib/errors/error-sink', () => ({ reportError: native.reportError }));
// Metro gives an asset's number for its require; node would run the file as code.
// eslint-disable-next-line @typescript-eslint/no-deprecated -- the only hook of a CommonJS require
createRequire(import.meta.url).extensions['.wav'] = (module) => {
  module.exports = 1;
};

const chooseSound = async () => {
  const { playSignalExample } = await import('./play-signal-example');
  playSignalExample('sound');
  await Promise.resolve();
  await Promise.resolve();
};

beforeEach(() => {
  vi.resetModules();
  native.players.length = 0;
  native.reportError.mockReset();
});

describe('the example of the sound signal', () => {
  it('plays from its start on every choice, with one player', async () => {
    await chooseSound();
    native.players[0]?.tell(null);
    await chooseSound();
    expect(native.players).toHaveLength(1);
    expect(native.players[0]?.play).toHaveBeenCalledTimes(2);
    expect(native.players[0]?.seekTo.mock.calls).toEqual([[0]]);
    expect(native.reportError).not.toHaveBeenCalled();
  });

  it('reports a native failure once, lets the player go, and plays with a new one next time', async () => {
    await chooseSound();
    native.players[0]?.tell('no decoder');
    native.players[0]?.tell('no decoder');
    expect(native.reportError.mock.calls).toEqual([
      ['signal', 'the example sound did not play: no decoder'],
    ]);
    expect(native.players[0]?.remove).toHaveBeenCalledTimes(1);
    await chooseSound();
    expect(native.players).toHaveLength(2);
    expect(native.players[1]?.play).toHaveBeenCalledTimes(1);
  });

  it('does the same when going back to the start fails', async () => {
    await chooseSound();
    native.players[0]?.seekTo.mockRejectedValueOnce(new Error('gone'));
    await chooseSound();
    expect(native.reportError).toHaveBeenCalledTimes(1);
    await chooseSound();
    expect(native.players).toHaveLength(2);
  });
});
