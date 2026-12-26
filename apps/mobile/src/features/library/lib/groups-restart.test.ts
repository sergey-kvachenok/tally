import { COMMAND_KIND } from '@tally/shared/commands';
import { isLiveGroup } from '@tally/shared/exercise';
import { groupFieldsOf, type GroupKey } from '@tally/shared/model';
import { draggedBefore, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { expectKept, expectUndone } from '@/lib/runtime/testing/expect-kept';
import { type StartedApp, startApp } from '@/lib/runtime/testing/start-app';

import { groupsOf } from './library';
import { orderGroups } from './order-groups';
import { returnGroup } from './return-commands';

// The groups after the app was killed and started again, and after «Отменить».

const OWN = TEST_ID.OwnGroup;
const HOME = testUuid(43);

const liveKeys = (app: StartedApp): readonly GroupKey[] =>
  groupsOf(app.state())
    .filter(isLiveGroup)
    .map(({ key }) => key);
/** A finished drag: `key` stands before `before`. */
const move = (app: StartedApp, key: GroupKey, before: GroupKey) =>
  app.run(orderGroups(draggedBefore(liveKeys(app), key, before), groupsOf(app.state())));
const create = ({ run, newId }: StartedApp, id: string, name: string) =>
  run({ kind: COMMAND_KIND.CreateGroup, payload: { id, placeId: newId(), name } });
const archive = ({ run, newId }: StartedApp, key: GroupKey) =>
  run({ kind: COMMAND_KIND.ArchiveGroup, payload: { id: newId(), ...groupFieldsOf(key) } });

/** An own group put before «Широчайшие», and «Грудь» in the archive. */
const arranged = (): StartedApp => {
  const app = startApp();
  create(app, OWN, 'Мои базовые');
  move(app, OWN, 'lats');
  archive(app, 'chest');
  return app;
};

describe('the groups', () => {
  it('have their names, places and archive after a restart, ordered anew with one in the archive', () => {
    const app = arranged();
    move(app, 'calves', 'upper_back');
    const order = ['calves', 'upper_back', OWN, 'lats', 'shoulders', 'biceps'];
    expect(liveKeys(app).slice(0, 6)).toEqual(order);
    const again = expectKept(app, { ownGroups: { [OWN]: { name: 'Мои базовые' } } });
    expect(liveKeys(again).slice(0, 6)).toEqual(order);
    expect(liveKeys(again)).not.toContain('chest');
    // «Грудь» comes back to its turn, and a new group stands last.
    again.run(returnGroup('chest'));
    create(again, HOME, 'Дома');
    const last = expectKept(again, { ownGroups: { [HOME]: { name: 'Дома' } } });
    expect(liveKeys(last).slice(0, 3)).toEqual(['chest', 'calves', 'upper_back']);
    expect(liveKeys(last).slice(-2)).toEqual(['glutes', HOME]);
  });

  it.each<[string, (app: StartedApp) => ReturnType<StartedApp['run']>]>([
    ['the archive', (app) => archive(app, OWN)],
    ['the return', (app) => app.run(returnGroup('chest'))],
  ])('are as they were after «Отменить» of %s', (_name, act) => {
    const app = arranged();
    expectUndone(app, () => act(app));
  });
});
