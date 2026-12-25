# The load of the catalog

`pnpm db:catalog` loads the exercise catalog (`packages/shared/src/catalog/`) into a database
(`catalog-load.ts`: what it writes, stamps and refuses; the connection: `docs/setup.md`, "After the
first deployment"). `deploy-dev` runs it on every deployment, after the migrations and before the app
update. `deploy-prod` does not yet. On a local stack it is run by hand after `supabase db reset`, which
loads no seed (`config.toml`, `[db.seed]`).
