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

Node: the version `engines.node` of the root `package.json` requires. Android Studio with an SDK and USB debugging on the phone (Expo Go does not
work: the app uses native modules).

## 2. Expo / EAS

1. `npm i -g eas-cli`, `eas login`.
2. In `apps/mobile`: `eas init` → creates the project and prints `projectId`.
3. Put the id into the environment of every build and CI run: `EAS_PROJECT_ID=<id>`
   (`app.config.ts` reads it; add it to `.env` locally and as an **EAS environment variable**
   plus a GitHub secret).
4. The app's two Supabase values, per EAS environment, in plain text (they ship in the app, and
   `eas update` cannot read a secret one):

   ```bash
   eas env:set --name EXPO_PUBLIC_SUPABASE_URL --value "https://$SUPABASE_PROJECT_REF_DEV.supabase.co" --environment development --environment preview --visibility plaintext --non-interactive
   eas env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value '<anon key of the dev project>' --environment development --environment preview --visibility plaintext --non-interactive
   ```

   `production` gets the prod project's values when that project exists (§3 step 2).
   `EXPO_PUBLIC_ENV` is not set here: `eas.json` gives it to a build, `deploy-dev` to an update.

5. Create a personal access token at expo.dev → `EXPO_TOKEN` (GitHub secret).
6. The Android signing key of the dev app, once, before CI builds: in `apps/mobile`,
   `APP_ENV=dev eas credentials --platform android` → profile `preview` → set up a new keystore,
   and keep a downloaded copy. An installed app is updated only by a build signed with the same key.
   Without this step the first non-interactive build makes a key by itself (EAS CLI 18.2 and later).
7. First builds, installed on your own phone:
   `eas build --profile development --platform android` (dev client, "Tally Dev")
   from step 21, `eas build --profile production --platform android` (AAB for Play; a local APK for
   yourself: `eas build --profile production --platform android --local` after changing
   `buildType` for that run).

## 3. Supabase

1. `npm i -g supabase`, `supabase login` → an access token: `SUPABASE_ACCESS_TOKEN`.
2. One project exists: dev, `$SUPABASE_PROJECT_REF_DEV`. Prod, `$SUPABASE_PROJECT_REF_PROD`, is
   created at step 21, and every line about it here waits for that. In a project's settings →
   Database copy the password: `SUPABASE_DB_PASSWORD_DEV`, `SUPABASE_DB_PASSWORD_PROD`.
3. Enable anonymous sign-ins (Authentication → Providers) in each project.
4. Who deploys a hosted project and how: `docs/knowledge-map/decisions/platform.md`,
   "Branches". The migration and Edge Function steps: `.github/workflows/deploy-dev.yml`,
   `deploy-prod.yml`.
5. Once there is an Edge Function, keep "Verify JWT" on in each project. How the caller's
   identity reaches SQL: `supabase/functions/README.md`.

### After the first deployment: security checks

The schema test database has only test stand-ins for Supabase's roles and default grants
(`supabase/tests/README.md`), so these are checked on Supabase itself. The numbers are the items other
documents name.

**Items 1, 2, 3, 4, 6 and 7: automated.** The queries are the files of `supabase/checks/`; which file
checks what and the exact rows it must answer have one owner, `supabase/schema/security-checks.ts`,
which the schema tests read too. `pnpm db:security` runs them all as `postgres` through `psql`, prints
their rows and fails on any difference. `deploy-dev` runs it after the migrations of every deployment
(job `security checks and catalog (dev)`), loads the exercise catalog right after it with the same
connection settings (`pnpm db:catalog`, `supabase/seed/README.md`), and the app update waits for both. By hand,
on a local stack after `supabase db reset` or on any project, give `psql` its connection in the
environment, the same for both scripts; a hosted project is reached over IPv4 through the session
pooler (Connect → Session pooler):

```sh
PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGDATABASE=postgres PGPASSWORD=postgres pnpm db:security
```

1. Default privileges: clients get nothing on the objects a later migration creates.
2. Client privileges, those on later objects included: exactly the grants
   `docs/knowledge-map/decisions/data-model.md` names ("One write path", "Function grants are
   explicit"). The check covers schema `public` only, so the project's API settings must expose no
   schema beyond those `supabase/config.toml` (`[api] schemas`) lists: look at them by hand.
3. `postgres`, the role the default privileges belong to, owns every table and view.
4. The server runs the major version of `supabase/config.toml` (the composite keys need 15 or
   later), and every table has row-level security.
5. A request's identity reaches SQL: below, with item 8.
6. Every function pins its `search_path`, and only the entry points clients call run with their
   owner's rights.
7. The client roles cannot log in or bypass row-level security and are no superusers. Whether they
   inherit is recorded as Supabase sets it: a change from the last run is looked into.

**Items 5 and 8: `pnpm db:live`, by hand** after the first deployment and after a migration that
changes the write path. It signs up two fresh anonymous accounts through the project's real API and
removes them, with the failure it injects, on every way out. It goes by its own record on the server
(`supabase/live/live-run.ts`), so it removes no other account, and a run that was killed outright is
cleaned up by a later one: that one refuses to start until the killed run can no longer be at work
(`ABANDONED_AFTER_MS`). Run it one at a time: two runs that clean up after the same killed one can
break each other. An account stays for good, anonymous and without a phone or a row, only when it
got on no record: its sign-up's answer was lost, the run was killed before recording it, or neither
recording nor deleting it worked (the run then says how many stayed). It takes under a minute and
prints no identifier. It accepts the dev project only (`supabase/live/live-target.ts`): in the shell
it needs `EXPO_PUBLIC_ENV=dev`, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` of
the dev project, `SUPABASE_PROJECT_REF_DEV` and `SUPABASE_ACCESS_TOKEN`. `pnpm db:live --local` runs
it on a local stack (its URL and anon key: `supabase status`).

- **Item 5.** A read of `user_settings` signed in as each account returns exactly that account's
  row, and a signed-out one is refused.
- **Item 8.** The write path under the deployed roles: the registration creates each account's
  settings row from the row sent; a batch applies; a resend answers duplicates; a change aimed at
  the other account's row is refused (`invalid_payload`) and leaves all the server holds of that
  account as it was; a failure in the middle of a batch answers a SQLSTATE and a fixed message, no
  SQL detail, and leaves nothing applied. Recorded, not judged: the `statement_timeout` a batch of
  `authenticated` runs under, and the size of the first request the REST route refuses for its size,
  if any, the representative batch (`OUTBOX_BATCH_SIZE` commands of `cmd_max_envelope_bytes()` each)
  being among those sent; any other failure of one fails the check. The server bounds neither the
  number of commands of a call nor its total size by itself (decisions/offline.md, "Server
  dispatcher").

**Item 9: on a phone, by steps** (the rows of these steps in `docs/acceptance.md`):

- step 3: a fresh install registers its device and the first settings change applies;
- step 9: the first workout reaches the server;
- step 20: a full pull reads every synced table.

### Causing a refused change on dev

The plaque of a refused change cannot be reached by using the app: the phone sends nothing the server
refuses. On dev a refusal is caused by data alone; `supabase/tests/phone-refusal.test.ts` runs the
same two scripts. Never on production.

1. On the phone: airplane mode, then a change of a setting; one more for a change that waits behind it.
2. From the app's SQLite (an emulator or a dev build): the account's `user_id` in `sync_meta` and
   the `envelope` of the command to refuse in `outbox`. Note its `commandId`.
3. Run `supabase/dev/refuse-waiting-command.sql` on the dev database as `postgres` (`$1`: the user
   id, `$2`: the envelope). The phone must have sent something before: the script needs its device.
4. The network back on: the plaque shows. «Повторить» sends the change under a new id, so it applies.
5. Clean up: run `supabase/dev/remove-caused-refusals.sql` (`$1`: the user id, `$2`: the noted ids).
   It returns the ids it took out; run again, it returns no row, which confirms the cleanup. Whoever
   ran step 3 does this.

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

   Sentry still derives the user's city from the IP address it does not store, so `tally-mobile`
   also has an **Advanced Data Scrubbing** rule that removes it (`tally-edge` gets the same rule
   with its first function):

   ```bash
   echo '{"relayPiiConfig":"{\"rules\":{\"0\":{\"type\":\"anything\",\"redaction\":{\"method\":\"remove\"}}},\"applications\":{\"$user.geo.**\":[\"0\"]}}"}' |
     sentry api projects/$SENTRY_ORG/tally-mobile/ -X PUT --input -
   ```

   The page then lists `[Remove] [Anything] from [$user.geo.**]`. The command replaces every advanced
   rule of the project: when others exist, add this one to them.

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
   lists the issue; `sentry issue view <short id>` shows a user with only `id`: no IP
   address and no city.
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

  | Secret                             | Used by                                                                                                                                          |
  | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `EXPO_TOKEN`                       | deploy-dev, deploy-prod (`eas update`, `eas build`, `eas submit`)                                                                                |
  | `EAS_PROJECT_ID`                   | deploy-dev, deploy-prod (`app.config.ts`)                                                                                                        |
  | `SUPABASE_ACCESS_TOKEN`            | deploy-dev, deploy-prod (`supabase link`, `db push`, `functions deploy`); deploy-dev (the pooler's host for the security checks and the catalog) |
  | `SUPABASE_DB_PASSWORD_DEV`         | deploy-dev (`supabase link`, `db push`, the security checks, the catalog)                                                                        |
  | `SUPABASE_DB_PASSWORD_PROD`        | deploy-prod                                                                                                                                      |
  | `SUPABASE_PROJECT_REF_DEV`         | deploy-dev (see "Identifiers")                                                                                                                   |
  | `SUPABASE_PROJECT_REF_PROD`        | deploy-prod (see "Identifiers")                                                                                                                  |
  | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | deploy-prod (`eas submit`)                                                                                                                       |
  | `SEMGREP_APP_TOKEN`                | ci (optional; without it `semgrep ci` runs with the public rule packs)                                                                           |
  | `SENTRY_AUTH_TOKEN`                | deploy-dev, deploy-prod (source maps after `eas update`; optional)                                                                               |
  | `SENTRY_ORG`                       | deploy-dev, deploy-prod (organization slug)                                                                                                      |
  | `SENTRY_PROJECT`                   | deploy-dev, deploy-prod (`tally-mobile`)                                                                                                         |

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

A merge into `develop` ships a JS update to channel `dev` on the next app launch. If EAS has no
usable build for the commit's runtime version (`apps/mobile/deploy/native-build.ts` says which builds
count), CI also builds a new dev APK (download from expo.dev and install).
`deploy-dev` can also be started by hand (Actions → deploy-dev → Run workflow, branch `develop`).
With `force_build` it builds the APK whatever EAS already has and is green only once EAS records the
build as finished and gives the address of its file; whether that file installs is checked on a
phone. Without it, a manual start builds nothing; a build that is missing is made by the next push.
A build of the same profile made by hand counts for the pushes after it.
A merge into `main` does the same for `prod` and submits the AAB it builds to the closed track. When
the build exists already, nothing is submitted: the update reaches it. If its submission failed, submit
that build by hand (`eas submit --platform android --profile production --id <build id>`).

Until the first install (`docs/knowledge-map/decisions/platform.md`, "First install") the phone's
local migration 1 may be rewritten (`.claude/rules/state-model.md`). A phone that ran an earlier
version of it has `PRAGMA user_version = 1` and skips the new one, so its tables lack the new
columns: clear the app's data (Android: Settings → Apps → Tally Dev → Storage → Clear storage)
or reinstall the dev build after such a change. Nothing on such a phone is kept for
compatibility.
