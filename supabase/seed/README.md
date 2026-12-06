# Seed

`catalog.json` (S1) is the source of the exercise catalog: 100–150 exercises with type,
muscle groups, equipment and ru/en/pl names and synonyms. A script lays it out into the
normalized tables; `catalog_version` lets the app pull deltas. SQL seeds for local
development go in `*.sql` here (see `config.toml`, `[db.seed]`).
