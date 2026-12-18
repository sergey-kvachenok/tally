# Races

`pnpm db:races` (`scripts/check-races.mjs`) proves what one PGlite session cannot: calls of the
write path that overlap. It starts a throwaway `postgres:<major>` container (the major version of
`supabase/config.toml`), applies the same Supabase stand-ins and migrations the schema tests
replay (`race-script.ts`), with the accounts and commands built by the production factories, and
runs `races.sql`: two client sessions per scenario through `dblink`, each checked to be the client
role with its account's subject, driven so their calls overlap, while the main session asserts
where each waits and what each answers. Every wait is bounded and the container is removed
whatever happens. CI runs it as its own job (`.github/workflows/ci.yml`); it needs Docker.

The scenarios are the blocks of `races.sql`, each headed by a comment that says what it shows;
the rows of acceptance 2b (`docs/acceptance.md`) cite them by name.

Each scenario fails when its mechanism is removed (the account lock of `apply_commands` or of
`register_device`, a key per account, one transaction per call).
