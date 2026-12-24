import { groupFieldsOf, type GroupKey, NO_GROUP } from '@tally/shared/model';
import { useState } from 'react';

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

/** The form of a new exercise with a name and a group to begin with. */
export const NewExercise = ({ name, group }: Props) => {
  const [opened] = useState(() => {
    const settings = readAppState(selectSettings);
    if (settings === null) return null;
    // The form keeps only a group it offers.
    const fields = group === null ? NO_GROUP : groupFieldsOf(group);
    return openNew({ name, group: fields, defaults: settings, newId: newUuid });
  });
  return opened === null ? null : <ExerciseForm opened={opened} inArchive={null} />;
};
