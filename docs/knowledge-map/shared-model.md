# shared-model — `packages/shared/src/model`

| Symbol                                  | File                      | Purpose                                                     | Notes                                          |
| --------------------------------------- | ------------------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| `USER_STATUS`                           | `src/model/constants.ts`  | `active` / `blocked` user status union                      | mirrors the check constraint in 0001           |
| `LOCALE` / `LOCALES` / `DEFAULT_LOCALE` | `src/model/constants.ts`  | Supported interface languages ru/en/pl; default ru          | catalog test iterates LOCALES                  |
| `THEME_NAME` / `DEFAULT_THEME`          | `src/model/constants.ts`  | Four theme ids: chalk (default), clay, steel, night         | keys of the mobile THEMES registry             |
| `THEME_MODE` / `DEFAULT_THEME_MODE`     | `src/model/constants.ts`  | system / light / dark preference                            | system follows the OS                          |
| `COLOR_SCHEME`                          | `src/model/constants.ts`  | Resolved light / dark scheme                                | ThemeTokens.colors is keyed by it              |
| `WEIGHT_UNIT`                           | `src/model/constants.ts`  | kg / lb display unit                                        | storage is always kg                           |
| `UNDO_WINDOW_MS`                        | `src/model/constants.ts`  | 5 s lifetime of the "Undo" toast                            | the only confirm UX                            |
| `TAB` / `TABS`                          | `src/model/app-routes.ts` | The four tab ids in display order                           | screen file names in app/(tabs)                |
| `APP_ROUTES`                            | `src/model/app-routes.ts` | Path builders for tabs, workout, template, settings         | never write a path literal                     |
| `uuidSchema`                            | `src/model/user.ts`       | Zod UUID used by every id field                             |                                                |
| `profileSchema` / `Profile`             | `src/model/user.ts`       | Row shape of `profiles` (status, timestamps, link reminder) | camelCase; mapping from snake_case in db layer |
| `userSettingsSchema` / `UserSettings`   | `src/model/user.ts`       | Row shape of `user_settings` incl. theme and theme_mode     |                                                |
