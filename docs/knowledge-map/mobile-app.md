# mobile-app — `apps/mobile/app`, `src/config`, `src/lib/i18n`, `src/components`

| Symbol                                   | File                                   | Purpose                                                                 | Notes                                |
| ---------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------ |
| `getEnv` / `readEnv` / `Env` / `APP_ENV` | `src/config/env.ts`                    | The only reader of EXPO_PUBLIC_*; Zod-validated, lazy, throws loudly    | Metro inlines by full variable name  |
| `detectLocale` / `useMessages`           | `src/lib/i18n/use-messages.ts`         | System locale narrowed to ru/en/pl; `t(key)` over MESSAGES              | user_settings.locale overrides in S2 |
| `Screen`                                 | `src/components/ui/screen.tsx`         | Themed safe-area container; requires testID                             |                                      |
| `TitleText` / `BodyText`                 | `src/components/ui/title-text.tsx`     | Themed heading / body text (body in body-text.tsx)                      |                                      |
| `PrimaryButton`                          | `src/components/ui/primary-button.tsx` | The one main action: ≥56 dp, accent fill, accessibility label           |                                      |
| `StubScreen`                             | `src/components/stub-screen.tsx`       | Placeholder tab body until its slice lands                              | delete with the last stub            |
| `RootLayout`                             | `app/_layout.tsx`                      | SafeArea + ThemeProvider + Stack                                        | default export (expo-router)         |
| `TabsLayout`                             | `app/(tabs)/_layout.tsx`               | Four tabs named from TAB, labels from MESSAGE_KEY                       | tab bar colours from theme           |
| `useFormatMessage`                       | `src/lib/i18n/use-format-message.ts`   | MessageRef (key + params) → text in the current locale                  | toast texts                          |
| `UndoToast`                              | `src/components/ui/undo-toast.tsx`     | Bottom toast with an optional ≥48 dp action; host owns lifetime         | S3 restyles                          |
| `ToastHost`                              | `src/components/toast-host.tsx`        | Shows the toast channel for UNDO_WINDOW_MS; Undo dispatches the inverse | in RootLayout                        |
