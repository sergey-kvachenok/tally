# Setup — what the author does by hand, once

Everything below is a one-time step outside the repository. Names of secrets are listed here
and used in `.github/workflows/*`; their values exist only in GitHub Secrets, EAS Secrets and
the local `.env`.

## 1. Local tools

```bash
corepack enable && corepack prepare pnpm@12.26.0 --activate   # or: npm i -g pnpm@12
pnpm install
cp .env.example .env            # fill in the dev project URL and anon key
pnpm check                      # typecheck + lint + test + dup + map:check + english:check
```

Node ≥ 22.13. Android Studio with an SDK and USB debugging on the phone (Expo Go does not
work: the app uses native modules).

## 2. Expo / EAS

1. `npm i -g eas-cli`, `eas login`.
2. In `apps/mobile`: `eas init` → creates the project and prints `projectId`.
3. Put the id into the environment of every build and CI run: `EAS_PROJECT_ID=<id>`
   (`app.config.ts` reads it; add it to `.env` locally and as an **EAS environment variable**
   plus a GitHub secret).
4. `eas secret:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --value https://<supabase-dev-ref>.supabase.co --type string`
   and the same for `EXPO_PUBLIC_SUPABASE_ANON_KEY` — per build profile use EAS environments:
   `development` / `preview` → dev values, `production` → prod values
   (`https://<supabase-prod-ref>.supabase.co`).
5. Create a personal access token at expo.dev → `EXPO_TOKEN` (GitHub secret).
6. First builds, installed on your own phone:
   `eas build --profile development --platform android` (dev client, "Tally Dev")
   `eas build --profile production --platform android` (AAB for Play; a local APK for
   yourself: `eas build --profile production --platform android --local` after changing
   `buildType` for that run).

## 3. Supabase

1. `npm i -g supabase`, `supabase login` → an access token: `SUPABASE_ACCESS_TOKEN`.
2. Two projects exist: dev `<supabase-dev-ref>`, prod `<supabase-prod-ref>`. In each
   project's settings → Database copy the password: `SUPABASE_DB_PASSWORD_DEV`,
   `SUPABASE_DB_PASSWORD_PROD`.
3. Enable anonymous sign-ins (Authentication → Providers) in both projects.
4. Locally: `supabase link --project-ref <supabase-dev-ref>`, then
   `supabase db push` applies `supabase/migrations` to dev (CI does this on every merge to
   `develop`).
5. Edge Functions: CI runs `supabase functions deploy` after `db push`; by hand:
   `supabase functions deploy apply_commands --project-ref <ref>`. Keep "Verify JWT" on (the
   default): the function forwards the caller's token and needs no secret of its own
   (`SUPABASE_URL` / `SUPABASE_ANON_KEY` are injected by the platform).
6. Realtime: migration 0020 adds `public.command_log` to the `supabase_realtime`
   publication. Check Database → Publications → `supabase_realtime` lists `command_log` in
   both projects; if the publication did not exist when 0020 ran, add the table there by hand.
7. Pull bound: `sync_pull_bound()` (0022, 0023) is security definer and reads
   `pg_stat_activity` for other sessions' `xact_start`; its owner must see them. Check once
   per project in the SQL editor: `select pg_has_role('postgres', 'pg_read_all_stats',
'member');` is `true` (it is on Supabase). If it were `false`, every pull fails with
   "the owner is not a member of pg_read_all_stats" until the role is granted.

### After the first deployment: security checks

Run each query in the SQL editor of both projects after the first `db push` (as `postgres`,
the migration role) and again after any migration that creates tables or changes grants.
Items 1 and 3 cannot be verified in the test database (PGlite has none of Supabase's default
grants or roles): they must be run on Supabase, locally after `supabase db reset` and on the
hosted projects.

1. Default privileges: for role `postgres` (schema `public` and global), type `r` gives `anon`
   and `authenticated` no write privilege (no `a`, `w`, `d`, `D`, `x`, `t` in their entries).

   ```sql
   select pg_get_userbyid(defaclrole), defaclnamespace::regnamespace, defaclobjtype, defaclacl
   from pg_default_acl order by 1, 2, 3;
   ```

2. Client write grants: exactly two rows, `devices` / `authenticated` / `INSERT` and `UPDATE`.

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

4. Every table and view is owned by `postgres` (the role the default privileges belong to):
   no rows.

   ```sql
   select relname, pg_get_userbyid(relowner) from pg_class
   where relnamespace = 'public'::regnamespace and relkind in ('r', 'v')
     and pg_get_userbyid(relowner) <> 'postgres';
   ```

5. Security definer functions clients may call: only `apply_commands`, `sync_pull_bound`,
   `is_active_user`, `is_admin`.

   ```sql
   select p.oid::regprocedure from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
   ```

6. `show server_version;` is 15 or later (`on delete set null (column)` of 0052), and every
   table has RLS on: no rows.

   ```sql
   select relname from pg_class
   where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;
   ```

7. Smoke test on a phone: a fresh install upserts its device, the first StartWorkout applies,
   a full pull reads every table.

## 4. Sentry: projects, DSN, token, where they go

Errors of the app and of the Edge Function go to Sentry. Without a DSN nothing is initialised
and nothing fails (local dev, tests, web previews), so this step can wait.

1. Install the Sentry CLI and sign in from your own terminal (`curl -fsSL https://cli.sentry.dev/install | bash`,
   or the handoff prompt copied from sentry.io) and follow what it prints.
2. Projects (create them if the CLI did not, reuse them if they exist):
   - `tally-mobile` — platform React Native;
   - `tally-edge` — platform Deno (Supabase Edge Function `apply_commands`).
3. In both projects: Settings → Security & Privacy → turn on **Prevent Storing of IP
   Addresses** and keep **Data Scrubber** on. The code already sends no PII (only the anonymous
   user id), this makes the server side match.
4. Auth token for source maps: Settings → Auth Tokens → create an **organization token** (it
   carries the `org:ci` scope source-map upload needs). Never put it in a file of the repository — not in
   `app.json`, `app.config.ts`, `sentry.properties` or `.env.sentry-build-plugin`. If the CLI
   wizard wrote it into one of these, delete it there.
5. Put the values here (names exactly as below):

   | Name                     | Value                                          | Where                                                                                                                         |
   | ------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
   | `EXPO_PUBLIC_SENTRY_DSN` | DSN of `tally-mobile` (Settings → Client Keys) | EAS environment variables (`development`, `preview`, `production`; visibility "plain text" — a DSN is public); `.env` locally |
   | `SENTRY_AUTH_TOKEN`      | the organization token from step 4             | EAS environment variable (all environments, visibility **secret**) and GitHub secret                                          |
   | `SENTRY_ORG`             | organization slug                              | EAS environment variable (all environments) and GitHub secret                                                                 |
   | `SENTRY_PROJECT`         | `tally-mobile`                                 | EAS environment variable (all environments) and GitHub secret                                                                 |
   | `SENTRY_DSN`             | DSN of `tally-edge`                            | Supabase function secret in **both** projects                                                                                 |

   ```bash
   eas env:create --name EXPO_PUBLIC_SENTRY_DSN --value <dsn> --environment development --environment preview --environment production --visibility plaintext
   eas env:create --name SENTRY_AUTH_TOKEN --value <token> --environment development --environment preview --environment production --visibility secret
   supabase secrets set SENTRY_DSN=<tally-edge dsn> --project-ref <supabase-dev-ref>
   supabase secrets set SENTRY_DSN=<tally-edge dsn> --project-ref <supabase-prod-ref>
   ```

   To separate dev and prod in Sentry, nothing else is needed: the app sends `environment`
   `dev` / `prod` (`APP_ENV`), release and dist are the runtime version.

6. Source maps: EAS Build uploads them through the `@sentry/react-native/expo` plugin when
   `SENTRY_AUTH_TOKEN` is in the build environment; the deploy workflows run
   `npx sentry-expo-upload-sourcemaps dist` after `eas update` (skipped without the token).
7. `@sentry/react-native` is a native module: build a new development client
   (`eas build --profile development --platform android`) before testing it on a phone.
8. Check: set `EXPO_PUBLIC_SENTRY_DSN` in `.env`, start the dev client, make a render throw —
   the app shows "Something went wrong" with "Try again" and the event appears in
   `tally-mobile` with the tag `kind: render`.

## 5. GitHub

Create the repository, push `main` and `develop`, then:

- Settings → Secrets and variables → Actions — add:

  | Secret                             | Used by                                                                  |
  | ---------------------------------- | ------------------------------------------------------------------------ |
  | `EXPO_TOKEN`                       | deploy-dev, deploy-prod (`eas update`, `eas build`, `eas submit`)        |
  | `EAS_PROJECT_ID`                   | deploy-dev, deploy-prod (`app.config.ts`)                                |
  | `SUPABASE_ACCESS_TOKEN`            | deploy-dev, deploy-prod (`supabase link`, `db push`, `functions deploy`) |
  | `SUPABASE_DB_PASSWORD_DEV`         | deploy-dev                                                               |
  | `SUPABASE_DB_PASSWORD_PROD`        | deploy-prod                                                              |
  | `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | deploy-prod (`eas submit`)                                               |
  | `SEMGREP_APP_TOKEN`                | ci (optional; without it `semgrep ci` runs with the public rule packs)   |
  | `SENTRY_AUTH_TOKEN`                | deploy-dev, deploy-prod (source maps after `eas update`; optional)       |
  | `SENTRY_ORG`                       | deploy-dev, deploy-prod (organization slug)                              |
  | `SENTRY_PROJECT`                   | deploy-dev, deploy-prod (`tally-mobile`)                                 |

- Branch protection on `develop` and `main`: require the `ci` checks, no direct pushes.
- Security → enable Dependabot alerts (the config in `.github/dependabot.yml` opens weekly PRs).

## 6. Google Play closed testing

1. Play Console developer account; create the app "Tally", package `app.tally`.
2. Create a service account with "Release manager" rights, download its JSON →
   `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (the whole file content as the secret value).
3. Upload the first AAB by hand (Play requires one manual upload before API uploads).
4. Closed testing → create a track (`internal` is what `eas.json` submits to), add a tester
   list (emails or a Google group), share the opt-in link.
5. Before publishing the test: privacy policy URL, Data safety form (workouts, anonymous id,
   microphone for voice), account deletion inside the app and via a web link.

## 7. Every day

```bash
pnpm mobile:start        # Metro for the dev client ("Tally Dev" on the phone)
pnpm check               # before every commit
git push                 # after every slice: PR into develop; develop → main is a release
```

A merge into `develop` ships a JS update to channel `dev` on the next app launch. If the
native fingerprint changed, CI also builds a new dev APK (download from expo.dev and install).
A merge into `main` does the same for `prod` and submits an AAB to the closed track.
