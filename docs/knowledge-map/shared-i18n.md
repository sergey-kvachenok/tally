# shared-i18n — `packages/shared/src/i18n`

| Symbol                                          | File                      | Purpose                                                                        | Notes                                |
| ----------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------ | ------------------------------------ |
| `MESSAGE_KEY` / `MessageKey`                    | `src/i18n/keys.ts`        | Every interface string key                                                     | add the key, then all three catalogs |
| `Messages`                                      | `src/i18n/keys.ts`        | Complete catalog type: a locale missing a key fails typecheck                  |                                      |
| `MESSAGES`                                      | `src/i18n/catalog.ts`     | Catalogs keyed by Locale (ru, en, pl)                                          | mobile useMessages reads it          |
| `ru` / `en` / `pl`                              | `src/i18n/messages/ru.ts` | Locale catalogs (one file each: messages/en.ts, messages/pl.ts)                | no abbreviations in values           |
| `formatMessage` / `MessageRef` / `MessageParam` | `src/i18n/format.ts`      | Text of a key with `{name}` params; numbers per locale, nested refs translated | missing param stays visible          |
| `placeholdersOf`                                | `src/i18n/format.ts`      | Parameter names of a catalog value                                             | test: same params in every locale    |
