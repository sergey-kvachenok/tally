# Races

`pnpm db:races` (`scripts/check-races.mjs`) proves what one PGlite session cannot: calls of the
write path that overlap. It starts a throwaway `postgres:<major>` container (the major version of
`supabase/config.toml`), applies the same Supabase stand-ins and migrations the schema tests
replay (`race-script.ts`), with the accounts and commands built by the production factories, and
runs `races.sql`: two client sessions per scenario through `dblink`, each checked to be the client
role with its account's subject, driven so their calls overlap, while the main session asserts
where each waits and what each answers. Every wait is bounded and the container is removed
whatever happens. CI runs it as its own job (`.github/workflows/ci.yml`); it needs Docker.

| Scenario | What it shows (acceptance 2b)                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| R1       | A resend racing its send waits for the account's lock, then answers duplicates; the rows are one application    |
| R2       | Two batches of distinct commands: the second waits for the account's lock before it writes, then applies after  |
| R3       | Two phones of a new account register at once: one open phone, its row the settings, the other answered not open |
| R4       | One phone registers twice at once: both answered open, the first row kept                                       |
| R5       | A statement timeout after a command wrote, mid-batch: 57014, nothing of the call stays, the resend applies      |
| R6       | Two accounts send the same command id from the same phone id at once: neither waits, each gets its own result   |

Each scenario fails when its mechanism is removed (the account lock of `apply_commands` or of
`register_device`, a key per account, one transaction per call).
