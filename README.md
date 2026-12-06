# Tally

Журнал силовых тренировок: запись подходов одним касанием или голосом, таймер отдыха на
экране блокировки, программы и прогресс. React Native / Expo + Supabase, Android первым.

## Структура

```
packages/shared/   контракт: модель, Zod-схемы, словарь команд, чистые расчёты, ключи i18n (ru/en/pl)
apps/mobile/       Expo-приложение: expo-router (вкладки Сегодня · Программа · Библиотека · Прогресс),
                   темы Мел / Глина / Сталь / Ночь через токены, env через Zod
supabase/          миграции, RLS, Edge Functions, seed, pgTAP
docs/              setup.md (ручные шаги автора), dependencies.md, acceptance.md, knowledge-map/, ai-native/
.claude/rules/     инварианты по областям; CLAUDE.md — правила кода
.github/           CI на PR, деплой dev (develop) и prod (main), Dependabot
```

Две среды на одном телефоне: «Tally Dev» (`app.tally.dev`, канал обновлений `dev`, проект
Supabase dev) и «Tally» (`app.tally`, канал `prod`, проект prod). Ветки: `develop` → dev,
`main` → prod.

## Запуск

```bash
pnpm install
cp .env.example .env          # URL и anon key dev-проекта
pnpm check                    # typecheck + lint + test + dup + map:check
pnpm mobile:start             # Metro для dev-сборки на телефоне
```

Dev-сборка ставится один раз: `eas build --profile development --platform android` (см.
`docs/setup.md`). Expo Go не подходит — есть нативные модули.

## Правила

`CLAUDE.md` — как пишется код (reuse-first, границы пакетов, команды вместо прямых записей,
токены вместо цветов). `KNOWLEDGE_MAP.md` — индекс переиспользуемых единиц.
