import { catalogFields } from '@tally/shared/exercise';
import { APP_ROUTES, TAB } from '@tally/shared/model';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { APP_ERROR_KIND } from '@/lib/errors/constants';
import { reportError } from '@/lib/errors/error-sink';
import { archiveOf, type InArchive, useInArchive } from '@/features/library';
import type { Catalog } from '@/lib/db/catalog-view';
import { useRenderProbe } from '@/lib/perf/render-probe';
import type { AppState } from '@/lib/store/app-state';
import { newUuid } from '@/lib/store/new-uuid';
import { selectCatalogEdits, selectOwnExercises, selectSettings } from '@/lib/store/selectors';
import { readAppState, readShownCatalog } from '@/lib/store/use-app-store';

import { useTimesRestored } from '../hooks/exercise-ui-store';
import { openCatalog, type OpenedForm, openStored } from '../lib/exercise-draft';
import { ExerciseForm } from './exercise-form';

type Opening = {
  readonly form: OpenedForm | null;
  readonly isBroken: boolean;
};

const NOT_THERE: Opening = { form: null, isBroken: false };

const openOwn = (state: AppState, id: string): Opening => {
  const { exerciseSets, exerciseSetIds } = state;
  const settings = selectSettings(state);
  const exercise = selectOwnExercises(state)[id];
  if (settings === null || exercise === undefined) return NOT_THERE;
  const stored = (exerciseSetIds[id] ?? []).flatMap((setId) => exerciseSets[setId] ?? []);
  // Every stored exercise has a set. A form without them would save a list of its own over them.
  if (stored.length === 0) return { form: null, isBroken: true };
  return { form: openStored(exercise, stored, settings), isBroken: false };
};

const openFromCatalog = (catalog: Catalog, state: AppState, slug: string): Opening => {
  const { exerciseEditSets, exerciseEditSetIds } = state;
  const settings = selectSettings(state);
  const entry = catalog.find((exercise) => exercise.slug === slug);
  if (settings === null || entry === undefined) return NOT_THERE;
  const row = Object.values(selectCatalogEdits(state)).find(
    ({ exerciseSlug }) => exerciseSlug === slug,
  );
  const form = openCatalog({
    slug,
    catalog: catalogFields(entry, settings.locale),
    row,
    setRows: (exerciseEditSetIds[row?.id ?? ''] ?? []).flatMap((id) => exerciseEditSets[id] ?? []),
    defaults: settings,
    newId: newUuid,
  });
  return { form, isBroken: false };
};

const open = (catalog: Catalog, id: string): Opening & { readonly inArchive: InArchive | null } => {
  const state = readAppState((now) => now);
  const opening =
    id in selectOwnExercises(state) ? openOwn(state, id) : openFromCatalog(catalog, state, id);
  return { ...opening, inArchive: archiveOf(catalog, state, id) };
};

type OpenedProps = { readonly catalog: Catalog; readonly id: string };

const OpenedExercise = ({ catalog, id }: OpenedProps) => {
  const [{ form, isBroken, inArchive }] = useState(() => open(catalog, id));
  useEffect(() => {
    if (isBroken) reportError(APP_ERROR_KIND.IncompleteRows, 'an own exercise has no sets');
  }, [isBroken]);
  if (form === null) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <ExerciseForm opened={form} inArchive={inArchive} />;
};

/**
 * The form of an exercise of the library, as it was stored when the form was opened: of an own one by
 * its id, of a catalog one by its slug; one in the archive is only looked at (requirements 4.9). The
 * library when it is not there or not whole. The catalog stays the one there was then, for the exercise
 * and for whether it is in the archive. Nothing changes an open form from outside but an
 * «Отменить»: of a reset, or of what took the exercise to the archive or out of it. The user asked for
 * it, so the form opens again as the exercise is then, and what was typed in it since is given up.
 */
export const StoredExercise = ({ id }: { readonly id: string }) => {
  useRenderProbe('StoredExercise');
  const timesRestored = useTimesRestored(id);
  const [catalog] = useState(() => readShownCatalog() ?? []);
  const inArchive = useInArchive(catalog, id);
  return <OpenedExercise key={`${timesRestored} ${String(inArchive)}`} catalog={catalog} id={id} />;
};
