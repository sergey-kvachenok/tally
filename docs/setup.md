# Setup — what the author does by hand, once

Everything below is a one-time step outside the repository. Names of secrets are listed here
and used in `.github/workflows/*`; their values exist only in GitHub Secrets, EAS Secrets and
the local `.env`.

## Identifiers

Account and project identifiers are not secrets (the Supabase URL ships in the app), but they
never appear in tracked files (`pnpm ids:check` refuses them). Each lives in the environment;
the commands below read it from the shell. GitHub stores them as secrets, not variables: the
repository is public and only a secret's value is masked in the workflow logs.

| Variable                    | What                                   | Lives in                                                        |
| --------------------------- | -------------------------------------- | --------------------------------------------------------------- |
| `SUPABASE_PROJECT_REF_DEV`  | ref of the dev Supabase project        | GitHub secret; your local env file                              |
| `SUPABASE_PROJECT_REF_PROD` | ref of the prod Supabase project       | GitHub secret; your local env file                              |
| `SENTRY_ORG`                | slug of the Sentry organization        | GitHub secret; EAS `preview`, `production`; your local env file |
| `EAS_PROJECT_ID`            | EAS project id (`eas init`, §2 step 3) | GitHub secret; EAS environment; `.env`                          |

Load them into the shell before running any command below from your local, git-ignored env
file (`NAME=value` lines; keep it outside the repository or in a git-ignored path):

```bash
set -a; . /path/to/your-local-ids.env; set +a
```

## 1. Local tools

```bash
corepack enable && corepack prepare pnpm@12.26.0 --activate   # or: npm i -g pnpm@12
pnpm install
cp .env.example .env            # fill in the dev project URL and anon key
pnpm check                      # the repository checks (the `check` script of package.json)
```

Node ≥ 22.13. Android Studio with an SDK and USB debugging on the phone (Expo Go does not
work: the app uses native modules).

## 2. Expo / EAS

1. `npm i -g eas-cli`, `eas login`.
2. In `apps/mobile`: `eas init` → creates the project and prints `projectId`.
3. Put the id into the environment of every build and CI run: `EAS_PROJECT_ID=<id>`
   (`app.config.ts` reads it; add it to `.env` locally and as an **EAS environment variable**
   plus a GitHub secret).
4. `eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --value "https://$SUPABASE_PROJECT_REF_DEV.supabase.co" --type string`
   and the same for `EXPO_PUBLIC_SUPABASE_ANON_KEY` — per build profile use EAS environments:
   `development` / `preview` → dev values, `production` → prod values
   (`https://$SUPABASE_PROJECT_REF_PROD.supabase.co`).
5. Create a personal access token at expo.dev → `EXPO_TOKEN` (GitHub secret).
6. First builds, installed on your own phone:
   `eas build --profile development --platform android` (dev client, "Tally Dev")
   `eas build --profile production --platform android` (AAB for Play; a local APK for
   yourself: `eas build --profile production --platform android --local` after changing
   `buildType` for that run).

## 3. Supabase

1. `npm i -g supabase`, `supabase login` → an access token: `SUPABASE_ACCESS_TOKEN`.
2. Two projects exist: dev `$SUPABASE_PROJECT_REF_DEV`, prod `$SUPABASE_PROJECT_REF_PROD`.
   In each project's settings → Database copy the password: `SUPABASE_DB_PASSWORD_DEV`,
   `SUPABASE_DB_PASSWORD_PROD`.
3. Enable anonymous sign-ins (Authentication → Providers) in both projects.
4. Locally: `supabase link --project-ref "$SUPABASE_PROJECT_REF_DEV"`, then
   `supabase db push --remote` applies `supabase/migrations` to dev; without `--remote` the
   CLI targets the local stack. The hosted push, by hand or by the deploy workflow, waits for
   the owner-led reset of the hosted database and its migration history; the deploy workflow
   is switched on with it (`docs/knowledge-map/decisions/platform.md`, "Branches" and "First
   install"). Once it is on, CI does this on every merge to `develop`.
5. Edge Functions (once there is a function): CI runs `supabase functions deploy` after
   `db push`; by hand:
   `supabase functions deploy <function> --project-ref "$SUPABASE_PROJECT_REF_DEV"`. Keep
   "Verify JWT" on (the default): a function forwards the caller's token and needs no secret
   of its own (`SUPABASE_URL` / `SUPABASE_ANON_KEY` are injected by the platform).

### After the first deployment: security checks

There is no migration yet; a check that needs tables or functions says so. Run each query in the
SQL editor of both projects after the first `db push` (as `postgres`, the migration role) and
again after any migration that creates tables or changes grants. Items 1 and 3 cannot be
verified in the schema test database (PGlite has none of Supabase's default grants or roles):
they must be run on Supabase, locally after `supabase db reset` and on the hosted projects.

1. Default privileges: for role `postgres` (schema `public` and global), type `r` gives `anon`
   and `authenticated` no write privilege (no `a`, `w`, `d`, `D`, `x`, `t` in their entries).

   ```sql
   select pg_get_userbyid(defaclrole), defaclnamespace::regnamespace, defaclobjtype, defaclacl
   from pg_default_acl order by 1, 2, 3;
   ```

2. Client write grants (once the `devices` table exists): exactly two rows, `devices` /
   `authenticated` / `INSERT` and `UPDATE`.

   ```sql
   select c.relname, r, p from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join unnest(array['anon', 'authenticated']) r
   cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
   where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
     and has_table_privilege(r, c.oid, p);
   ```

3. A table created later gets no client write: both values `false`.

   ```sql
   begin;
   create table public.zz_probe (id int);
   select has_table_privilege('authenticated', 'public.zz_probe', 'INSERT'),
     has_table_privilege('anon', 'public.zz_probe', 'INSERT');
   rollback;
   ```

4. Every table and view is owned by `postgres` (the role the default privileges belong to;
   once there are tables or views): no rows.

   ```sql
   select relname, pg_get_userbyid(relowner) from pg_class
   where relnamespace = 'public'::regnamespace and relkind in ('r', 'v')
     and pg_get_userbyid(relowner) <> 'postgres';
   ```

5. Security definer functions clients may call (once there are functions): only those
   `docs/knowledge-map/decisions/data-model.md`, "Function grants are explicit", lists.

   ```sql
   select p.oid::regprocedure from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
   ```

6. `show server_version;` is 15 or later (the composite keys need it), and every table has RLS
   on (once there are tables): no rows.

   ```sql
   select relname from pg_class
   where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;
   ```

7. Smoke test on a phone (once the server write path and the pull exist): a fresh install
   upserts its device, the first StartWorkout applies, a full pull reads every table.

## 4. Sentry: projects, DSN, token, where they go

Errors of the app go to Sentry, and so will those of Edge Functions once there is one. Without a
DSN nothing is initialised and nothing fails (local dev, tests, web previews), so this step can
wait.

Organization `$SENTRY_ORG` (`https://$SENTRY_ORG.sentry.io`, data stored in the EU), team
`tally`. Sentry CLI: `curl -fsSL https://cli.sentry.dev/install | bash`, then `sentry auth login`.

1. Projects (they exist; on a new organization create them the same way):

   ```bash
   sentry project create $SENTRY_ORG/tally-mobile:react-native $SENTRY_ORG/tally-edge:deno --team tally
   sentry api projects/$SENTRY_ORG/tally-mobile/ -X PUT -F scrubIPAddresses=true
   sentry api projects/$SENTRY_ORG/tally-edge/ -X PUT -F scrubIPAddresses=true
   ```

   `tally-mobile` is the phone app, `tally-edge` the Edge Functions (none at present). The two
   `PUT`s turn on **Prevent Storing of IP Addresses** (Project Settings → Security & Privacy);
   **Data Scrubber** stays on (the default). The mobile app already sends no PII (only the
   anonymous user id); this makes the server side match. Check:
   `sentry api projects/$SENTRY_ORG/tally-edge/ | jq '{scrubIPAddresses, dataScrubber}'` → both
   `true`, and the same for `tally-mobile`.

2. DSNs: `sentry dsn list $SENTRY_ORG/tally-mobile` and
   `sentry dsn list $SENTRY_ORG/tally-edge`. A DSN is public (it ships in the app) but stays out
   of the repository.
3. Auth token for source maps: an **organization token** — Organization Settings → Developer
   Settings → Organization Tokens (`https://$SENTRY_ORG.sentry.io/settings/auth-tokens/`) →
   Create New Token. Its permissions are fixed and made for CI (releases, source-map upload);
   there are no scopes to pick. It is shown once. Not a personal token: that one stops working
   when its user leaves the organization. Never put the token in a file of the repository —
   not in `app.json`, `app.config.ts`, `sentry.properties` or `.env.sentry-build-plugin`. If a
   wizard wrote it into one of these, delete it there.
4. Where the values go:

   | Name                     | Value                 | Read by                                                                       | Set in                                                          |
   | ------------------------ | --------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
   | `EXPO_PUBLIC_SENTRY_DSN` | DSN of `tally-mobile` | `src/config/env.ts` (inlined into the JS bundle at build / `eas update` time) | EAS `development`, `preview`, `production` (plain text); `.env` |
   | `SENTRY_AUTH_TOKEN`      | the token from step 3 | `app.config.ts` (upload on/off), sentry-cli in EAS Build and deploy workflows | EAS `preview`, `production` (sensitive); GitHub secret          |
   | `SENTRY_ORG`             | organization slug     | `app.config.ts`, sentry-cli in EAS Build and deploy workflows                 | EAS `preview`, `production` (plain text); GitHub secret         |
   | `SENTRY_PROJECT`         | `tally-mobile`        | `app.config.ts`, sentry-cli in EAS Build and deploy workflows                 | EAS `preview`, `production` (plain text); GitHub secret         |
   | `SENTRY_DSN`             | DSN of `tally-edge`   | each Edge Function's `index.ts` (none at present)                             | Supabase function secret in **both** projects                   |

   `eas.json` sets no `environment`, so EAS picks it per profile: `development` → development,
   `preview` (the CI dev APK) → preview, `production` → production. Source maps are uploaded
   only for release builds, so the debug dev client (`development`) needs no token. The token
   is **sensitive**, not secret: `app.config.ts` reads it while EAS CLI resolves the config on
   your machine or the CI runner, where secret values are never readable; sensitive values are
   still masked in build logs. The CI upload after `eas update` takes the GitHub secret.

   EAS (in `apps/mobile`, after `eas init`; `eas env:set` creates or updates — the current
   EAS CLI has no `env:create`):

   ```bash
   eas env:set --name EXPO_PUBLIC_SENTRY_DSN --value '<tally-mobile DSN>' --environment development --environment preview --environment production --visibility plaintext --non-interactive
   eas env:set --name SENTRY_ORG --value "$SENTRY_ORG" --environment preview --environment production --visibility plaintext --non-interactive
   eas env:set --name SENTRY_PROJECT --value tally-mobile --environment preview --environment production --visibility plaintext --non-interactive
   eas env:set --name SENTRY_AUTH_TOKEN --value '<organization token>' --environment preview --environment production --visibility sensitive --non-interactive
   eas env:list production
   ```

   GitHub (in the repository checkout, as the repository owner; the first command
   asks for the token at a prompt, so it stays out of the shell history):

   ```bash
   gh secret set SENTRY_AUTH_TOKEN
   gh secret set SENTRY_ORG --body "$SENTRY_ORG"
   gh secret set SENTRY_PROJECT --body tally-mobile
   ```

   Supabase (logged in with the account that owns both projects; read once there is an Edge
   Function):

   ```bash
   supabase secrets set SENTRY_DSN='<tally-edge DSN>' --project-ref "$SUPABASE_PROJECT_REF_DEV"
   supabase secrets set SENTRY_DSN='<tally-edge DSN>' --project-ref "$SUPABASE_PROJECT_REF_PROD"
   ```

   To separate dev and prod in Sentry, nothing else is needed: the app sends `environment`
   `dev` / `prod` (`APP_ENV`), release and dist are the runtime version.

5. Source maps: EAS Build uploads them through the `@sentry/react-native/expo` plugin when
   `SENTRY_AUTH_TOKEN` is in the build environment; the deploy workflows run
   `npx sentry-expo-upload-sourcemaps dist` after `eas update` (skipped without the token).
6. `@sentry/react-native` is a native module: build a new development client
   (`eas build --profile development --platform android`) before testing it on a phone.

### Verify (on the first dev build)

1. App: with the DSN in `.env`, start the dev client, make a render throw (a temporary
   `throw new Error('sentry verify')` in a screen, not committed) — the app shows "Something
   went wrong" with "Try again". Then
   `sentry issue list $SENTRY_ORG/tally-mobile --query "kind:render environment:dev" --period 1h`
   lists the issue; `sentry issue view <short id>` shows a user with only `id` and no IP
   address.
2. Source maps: after the first `deploy-dev` run with the token, an error thrown by the OTA
   update shows `apps/mobile` file names and lines in its stack trace, not
   `index.android.bundle`.
3. Edge Function (once there is one):
   `supabase secrets list --project-ref "$SUPABASE_PROJECT_REF_DEV"` lists
   `SENTRY_DSN`; the first 5xx of an Edge Function appears in
   `sentry issue list $SENTRY_ORG/tally-edge --period 1h`.

## 5. GitHub

Create the repository, push `develop` and make it the default branch (`.github/dependabot.yml`
names no target branch, so Dependabot's pull requests go to the default branch). Then:

- Settings → Secrets and variables → Actions — add:

  | Secret                             | Used by                                                                  |
  | ---------------------------------- | ------------------------------------------------------------------------ |
  | `EXPO_TOKEN`                       | deploy-dev, deploy-prod (`eas update`, `eas build`, `eas submit`)        |
  | `EAS_PROJECT_ID`                   | deploy-dev, deploy-prod (`app.config.ts`)                                |
  | `SUPABASE_ACCESS_TOKEN`            | deploy-dev, deploy-prod (`supabase link`, `db push`, `functions deploy`) |
  | `SUPABASE_DB_PASSWORD_DEV`         | deploy-dev                                                               |
  | `SUPABASE_DB_PASSWORD_PROD`        | deploy-prod                                                              |
  | `SUPABASE_PROJECT_REF_DEV`         | deploy-dev (see "Identifiers")                                           |
  | `SUPABASE_PROJECT_REF_PROD`        | deploy-prod (see "Identifiers")                                          |
  | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | deploy-prod (`eas submit`)                                               |
  | `SEMGREP_APP_TOKEN`                | ci (optional; without it `semgrep ci` runs with the public rule packs)   |
  | `SENTRY_AUTH_TOKEN`                | deploy-dev, deploy-prod (source maps after `eas update`; optional)       |
  | `SENTRY_ORG`                       | deploy-dev, deploy-prod (organization slug)                              |
  | `SENTRY_PROJECT`                   | deploy-dev, deploy-prod (`tally-mobile`)                                 |

  Without its project ref a deploy workflow stops with an error before touching anything:

  ```bash
  gh secret set SUPABASE_PROJECT_REF_DEV --body "$SUPABASE_PROJECT_REF_DEV"
  gh secret set SUPABASE_PROJECT_REF_PROD --body "$SUPABASE_PROJECT_REF_PROD"
  ```

  A repository variable of the same name left from an earlier setup is no longer read; delete
  it (`gh variable delete SUPABASE_PROJECT_REF_DEV`).

- Protect each branch that `docs/knowledge-map/decisions/platform.md`, "Branches", names as
  protected (why, and how a step is merged, are there): changes only through a pull request;
  the jobs of `.github/workflows/ci.yml` are required status checks; no direct push and no force
  push; the rule applies to administrators too.
- Security → enable Dependabot alerts (the config in `.github/dependabot.yml` opens weekly PRs).

## 6. Google Play closed testing

1. Play Console developer account; create the app "Tally", package `app.tally`.
2. Create a service account with "Release manager" rights, download its JSON →
   `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (the whole file content as the secret value).
3. Upload the first AAB by hand (Play requires one manual upload before API uploads).
4. Closed testing → create a track (`internal` is what `eas.json` submits to), add a tester
   list (emails or a Google group), share the opt-in link.
5. Before publishing the test: privacy policy URL, Data safety form (workouts, body weight,
   the account id and the e-mail of the Apple or Google sign-in; no microphone: voice comes after
   the first version), account deletion inside the app; check here whether Google Play also
   asks for a deletion link on a website (`docs/knowledge-map/decisions/account.md`,
   "Deletion is confirmed by the server").

## 7. Every day

```bash
pnpm mobile:start        # Metro for the dev client ("Tally Dev" on the phone)
pnpm check               # before every commit
git push                 # the step branch, never develop: docs/knowledge-map/decisions/platform.md, "Branches"
```

A merge into `develop` ships a JS update to channel `dev` on the next app launch. If the
native fingerprint changed, CI also builds a new dev APK (download from expo.dev and install).
A merge into `main` does the same for `prod` and submits an AAB to the closed track.
