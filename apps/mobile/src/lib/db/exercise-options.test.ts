import { makeUserExercise, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { selectExerciseOptions } from './exercise-options';
import { seedChanges } from './testing/seed';
import { openMigratedNodeDb } from './testing/node-local-db';
import { writeRowChanges } from './write-row-changes';

const [SQUAT, BENCH, RETIRED] = [testUuid(70), testUuid(71), testUuid(72)];

const seeded = () => {
  const db = openMigratedNodeDb();
  const catalog = (id: string, slug: string, retired: string | null) => {
    db.run(
      `INSERT INTO catalog_exercises (id, slug, type, equipment, default_step_kg, default_step_lb,
       catalog_version, retired_at) VALUES (?, ?, 'weight_reps', 'barbell', 2.5, 5, 1, ?)`,
      [id, slug, retired],
    );
  };
  catalog(SQUAT, 'squat', null);
  catalog(BENCH, 'bench', null);
  catalog(RETIRED, 'old', '2026-01-01T00:00:00.000Z');
  db.run("INSERT INTO catalog_exercise_names VALUES (?, 'ru', 'Присед'), (?, 'en', 'Squat')", [
    SQUAT,
    SQUAT,
  ]);
  db.run("INSERT INTO catalog_exercise_names VALUES (?, 'ru', 'Жим лёжа')", [BENCH]);
  db.run("INSERT INTO catalog_exercise_synonyms VALUES (?, 'ru', 'Жим штанги лёжа')", [BENCH]);
  writeRowChanges(
    db,
    seedChanges({
      user_exercises: [
        makeUserExercise({ id: testUuid(80), catalogId: BENCH, name: null }),
        makeUserExercise({ id: testUuid(81), name: 'Мой тренажёр' }),
        makeUserExercise({ id: testUuid(82), name: 'Склеенный', mergedInto: testUuid(81) }),
      ],
    }),
  );
  return db;
};

describe('selectExerciseOptions', () => {
  it('offers live rows and untouched, not retired catalog exercises with names and synonyms', () => {
    const options = selectExerciseOptions(seeded(), TEST_ID.User);
    expect(options.map((o) => [o.exerciseId, o.catalogId, o.name.fallback])).toEqual([
      [testUuid(80), BENCH, 'Жим лёжа'],
      [testUuid(81), null, 'Мой тренажёр'],
      [null, SQUAT, 'Присед'],
    ]);
    expect(options[0]?.synonyms).toEqual(['Жим штанги лёжа']);
    expect(options[2]?.name.names).toEqual({ ru: 'Присед', en: 'Squat' });
  });
});
