import { groupFieldsOf, type GroupFields, type GroupKey, NO_GROUP } from '@tally/shared/model';
import { useState } from 'react';

import { groupsOf } from '@/features/library';
import type { AppState } from '@/lib/store/app-state';
import { newUuid } from '@/lib/store/new-uuid';
import { selectSettings } from '@/lib/store/selectors';
import { readAppState } from '@/lib/store/use-app-store';

import { openNew } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

type Props = {
  readonly name: string;
  /** Null: none is asked for. */
  readonly group: GroupKey | null;
};

/** The group a link asks for, when the library shows one like that; none otherwise. */
const groupIn = (state: AppState, asked: GroupKey | null): GroupFields => {
  const group = groupsOf(state).find(({ key, isArchived }) => key === asked && !isArchived);
  return group === undefined ? NO_GROUP : groupFieldsOf(group.key);
};

/** The form of a new exercise with a name and a group to begin with. */
export const NewExercise = ({ name, group }: Props) => {
  const [opened] = useState(() => {
    const state = readAppState((now) => now);
    const settings = selectSettings(state);
    if (settings === null) return null;
    return openNew({ name, group: groupIn(state, group), defaults: settings, newId: newUuid });
  });
  return opened === null ? null : <ExerciseForm opened={opened} inArchive={null} />;
};
