import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useRenderProbe } from '@/lib/perf/render-probe';
import { mount, type Mounted } from '@/testing/render-harness';

import { createSqliteReadModel } from '../db/sqlite-read-model';
import { INITIAL_APP_STATE } from './app-state';
import { appStore } from './app-store';
import { selectSettings } from './selectors';
import { projectInto } from './store-writes';
import { createHarness, type Harness, openSettingsDb, settingsInput } from './testing/harness';
import { useAppStore } from './use-app-store';
import { TEST_ID } from '@tally/shared/testing';

// Subscriptions by slice (state-model.md), driven through the real dispatch: an UpdateSettings
// re-renders the components that read the settings once (one store notification), and none
// that read another slice.

const SettingsReader = () => {
  useRenderProbe('SettingsReader');
  const settings = useAppStore(selectSettings);
  return <>{String(settings?.restTimerEnabled)}</>;
};

const GroupsReader = () => {
  useRenderProbe('GroupsReader');
  return <>{useAppStore((state) => Object.keys(state.ownGroups).length)}</>;
};

let h: Harness;
let m: Mounted;

beforeEach(() => {
  appStore.setState(INITIAL_APP_STATE, true);
  h = createHarness(openSettingsDb(), appStore);
  projectInto(appStore, createSqliteReadModel(h.db, TEST_ID.User));
  m = mount(
    <>
      <SettingsReader />
      <GroupsReader />
    </>,
  );
  m.reset();
});

afterEach(() => {
  m.unmount();
});

describe('useAppStore under dispatch', () => {
  it('re-renders a settings reader once per UpdateSettings and nothing else', () => {
    act(() => {
      h.dispatch(settingsInput({ restTimerEnabled: false }));
    });
    expect(m.container.textContent).toBe('false0');
    expect(Object.fromEntries(m.renders)).toEqual({ SettingsReader: 1 });
  });

  it('re-renders it once for a gesture of two UpdateSettings', () => {
    act(() => {
      h.gesture(() => {
        h.dispatch(settingsInput({ restTimerEnabled: false }));
        h.dispatch(settingsInput({ defaultRestSec: 60 }));
      });
    });
    expect(Object.fromEntries(m.renders)).toEqual({ SettingsReader: 1 });
  });
});
