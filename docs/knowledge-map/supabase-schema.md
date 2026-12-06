# supabase-schema — `supabase/migrations`

| Symbol                 | File                           | Purpose                                                                      | Notes                           |
| ---------------------- | ------------------------------ | ---------------------------------------------------------------------------- | ------------------------------- |
| `profiles`             | `migrations/0001_profiles.sql` | One row per auth user: status, created/deleted/anonymized, link reminder     | no email, no name               |
| `user_settings`        | `migrations/0001_profiles.sql` | Display unit, rest, progression, sound, vibration, locale, theme, theme_mode |                                 |
| `handle_new_user()`    | `migrations/0001_profiles.sql` | Trigger on auth.users insert: creates profile + settings                     | security definer                |
| `is_active_user(uuid)` | `migrations/0001_profiles.sql` | Policy predicate: caller is that user, active, not deleted                   | reuse in every user-owned table |
