import { describe, expect, it } from 'vitest';

import { SYNC_RETRY_BASE_MS, SYNC_RETRY_MAX_MS } from './constants';
import { SYNC_CLASS, SYNC_STOP } from './outcome-class';
import { createSyncEngine } from './sync-engine';
import type { SyncPassResult } from './sync-pass';
import { manualTimers, settle } from './testing/manual-timers';

// When a pass runs (sync-engine.ts): the passes are the test's, ended by hand.

const DONE: SyncPassResult = { done: true };
const BACKOFF: SyncPassResult = { done: false, cls: SYNC_CLASS.Network, stop: SYNC_STOP.Backoff };
const HELD: SyncPassResult = { done: false, cls: SYNC_CLASS.AuthLost, stop: SYNC_STOP.Held };
const PAUSED: SyncPassResult = { done: false, cls: SYNC_CLASS.Inactive, stop: SYNC_STOP.Paused };

const setup = () => {
  const timers = manualTimers();
  const app = { active: true };
  let started = 0;
  let running = 0;
  let mostAtOnce = 0;
  let end: (result: SyncPassResult) => void = () => undefined;
  let progress: () => void = () => undefined;
  const engine = createSyncEngine({
    timers,
    isActive: () => app.active,
    runPass: async (onProgress) => {
      started += 1;
      running += 1;
      mostAtOnce = Math.max(mostAtOnce, running);
      progress = onProgress;
      const result = await new Promise<SyncPassResult>((resolve) => {
        end = resolve;
      });
      running -= 1;
      return result;
    },
  });
  /** Ends the running pass. */
  const endPass = async (result: SyncPassResult) => {
    end(result);
    await settle();
  };
  return {
    engine,
    timers,
    app,
    endPass,
    progress: () => {
      progress();
    },
    started: () => started,
    mostAtOnce: () => mostAtOnce,
    /** Starts the pass that is due now, if one is, and ends it. */
    pass: async (result: SyncPassResult) => {
      timers.advance(0);
      await endPass(result);
    },
  };
};

describe('the sync engine', () => {
  it('starts a pass after a wake, never inside it, and one for several wakes', () => {
    const { engine, timers, started } = setup();
    engine.wake();
    engine.wake();
    expect(started()).toBe(0);
    timers.advance(0);
    expect(started()).toBe(1);
  });

  it('leaves no timer when there is nothing to do', async () => {
    const { engine, timers, pass } = setup();
    engine.resume();
    await pass(DONE);
    expect(timers.pending()).toEqual([]);
  });

  it('runs one pass at a time; wakes during one give one more', async () => {
    const { engine, timers, pass, endPass, started, mostAtOnce } = setup();
    engine.wake();
    timers.advance(0);
    engine.wake();
    engine.wake();
    timers.advance(0);
    expect(started()).toBe(1);
    await endPass(DONE);
    await pass(DONE);
    expect(started()).toBe(2);
    expect(timers.pending()).toEqual([]);
    expect(mostAtOnce()).toBe(1);
  });

  it('backs off longer after each failure up to the largest wait, and anew after progress', async () => {
    const { engine, timers, pass, endPass, progress } = setup();
    engine.resume();
    const waits: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      await pass(BACKOFF);
      const [wait = 0] = timers.pending();
      waits.push(wait);
      timers.advance(wait - 1);
      expect(timers.pending()).toEqual([wait]);
      timers.advance(1);
    }
    expect(waits).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000]);
    expect([waits[0], waits.at(-1)]).toEqual([SYNC_RETRY_BASE_MS, SYNC_RETRY_MAX_MS]);
    // A pass that delivered something before it failed starts over.
    progress();
    await endPass(BACKOFF);
    expect(timers.pending()).toEqual([SYNC_RETRY_BASE_MS]);
  });

  it('a wake never runs ahead of a backoff: the retry is its pass', async () => {
    const { engine, timers, pass, endPass, started } = setup();
    engine.wake();
    timers.advance(0);
    engine.wake();
    await endPass(BACKOFF);
    engine.wake();
    timers.advance(SYNC_RETRY_BASE_MS - 1);
    expect(started()).toBe(1);
    timers.advance(1);
    await pass(DONE);
    expect(started()).toBe(2);
    expect(timers.pending()).toEqual([]);
  });

  it('a hold ends only with a return to the foreground', async () => {
    const { engine, timers, pass, started } = setup();
    engine.wake();
    await pass(HELD);
    engine.wake();
    expect(timers.pending()).toEqual([]);
    engine.resume();
    await pass(DONE);
    expect(started()).toBe(2);
    engine.wake();
    timers.advance(0);
    expect(started()).toBe(3);
  });

  it.each([
    ['held', HELD],
    ['backing off', BACKOFF],
    ['paused', PAUSED],
    ['done', DONE],
  ])('a return to the foreground during a pass that ends %s starts one at once', async (...c) => {
    const { engine, timers, endPass, started } = setup();
    engine.wake();
    timers.advance(0);
    engine.resume();
    engine.wake();
    await endPass(c[1]);
    timers.advance(0);
    expect(started()).toBe(2);
  });

  it('a return to the foreground does not wait for the backoff', async () => {
    const { engine, timers, pass, app, started } = setup();
    engine.wake();
    await pass(BACKOFF);
    app.active = false;
    engine.pause();
    expect(timers.pending()).toEqual([]);
    engine.wake();
    expect(timers.pending()).toEqual([]);
    app.active = true;
    engine.resume();
    timers.advance(0);
    expect(started()).toBe(2);
  });

  it('nothing starts in the background, whatever a pass that ends there says', async () => {
    const { engine, timers, app, endPass, started } = setup();
    engine.wake();
    timers.advance(0);
    engine.wake();
    app.active = false;
    engine.pause();
    await endPass(BACKOFF);
    engine.resume();
    engine.wake();
    expect(timers.pending()).toEqual([]);
    expect(started()).toBe(1);
  });

  it('a pause is no failure: the backoff does not grow with it', async () => {
    const { engine, timers, pass } = setup();
    for (const result of [BACKOFF, PAUSED, PAUSED, BACKOFF]) {
      engine.resume();
      await pass(result);
    }
    expect(timers.pending()).toEqual([2 * SYNC_RETRY_BASE_MS]);
  });
});
