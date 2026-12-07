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

## 4. GitHub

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

- Branch protection on `develop` and `main`: require the `ci` checks, no direct pushes.
- Security → enable Dependabot alerts (the config in `.github/dependabot.yml` opens weekly PRs).

## 5. Google Play closed testing

1. Play Console developer account; create the app "Tally", package `app.tally`.
2. Create a service account with "Release manager" rights, download its JSON →
   `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (the whole file content as the secret value).
3. Upload the first AAB by hand (Play requires one manual upload before API uploads).
4. Closed testing → create a track (`internal` is what `eas.json` submits to), add a tester
   list (emails or a Google group), share the opt-in link.
5. Before publishing the test: privacy policy URL, Data safety form (workouts, anonymous id,
   microphone for voice), account deletion inside the app and via a web link.

## 6. Every day

```bash
pnpm mobile:start        # Metro for the dev client ("Tally Dev" on the phone)
pnpm check               # before every commit
git push                 # after every slice: PR into develop; develop → main is a release
```

A merge into `develop` ships a JS update to channel `dev` on the next app launch. If the
native fingerprint changed, CI also builds a new dev APK (download from expo.dev and install).
A merge into `main` does the same for `prod` and submits an AAB to the closed track.
