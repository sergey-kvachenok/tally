# mobile-db — `apps/mobile/src/lib/db`

Local SQLite mirror of the server state tables plus phone-only tables (outbox, caches).
Column names equal Postgres; booleans are INTEGER 0/1; timestamps ISO TEXT.

| Symbol                                                         | File                             | Purpose                                                                        | Notes                                   |
| -------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------- |
| `LOCAL_MIGRATIONS` / `LocalMigration` / `LOCAL_SCHEMA_VERSION` | `src/lib/db/migrations.ts`       | Ordered, forward-only SQLite migrations; applied by the db layer (S2)          | test mirrors server tables              |
| `ownedTable` / `ownedImmutableTable` / `plainTable` / `index`  | `src/lib/db/schema/ddl.ts`       | DDL builders adding the owned columns (id, user_id, clocks, client_ts)         |                                         |
| `CATALOG_TABLES`                                               | `src/lib/db/schema/catalog.ts`   | catalog_exercises + names / synonyms / muscles                                 | pulled by catalog_version               |
| `LIBRARY_TABLES`                                               | `src/lib/db/schema/library.ts`   | user_exercises, user_exercise_muscles, exercise_merges                         |                                         |
| `TEMPLATE_TABLES`                                              | `src/lib/db/schema/templates.ts` | templates, versions, superset groups, template exercises                       |                                         |
| `PROGRAM_TABLES`                                               | `src/lib/db/schema/programs.ts`  | programs, positions, periods, rounds, round items                              |                                         |
| `WORKOUT_TABLES`                                               | `src/lib/db/schema/workouts.ts`  | workouts, superset groups, workout exercises, pauses, sets, notes, body weight | rest_overrun_sec written by the applier |
| `LOCAL_TABLES`                                                 | `src/lib/db/schema/local.ts`     | sync_meta, user_settings, outbox, view_cache, entitlements_cache               | phone-only                              |
