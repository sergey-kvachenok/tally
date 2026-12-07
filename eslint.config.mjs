// Root ESLint flat config. Rules here are the mechanical half of CLAUDE.md:
// workspace boundaries, no default exports (except expo-router screens),
// no floating promises, no colours or font names outside the theme folder.
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const HEX_COLOUR = String.raw`^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$`;
const FONT_NAME = String.raw`\b(Onest|Manrope|IBM ?Plex|Golos ?Text|Unbounded)\b`;

/** supabase-js is used only in src/lib/sync. */
const SUPABASE_IN_SYNC = {
  group: ['@supabase/*'],
  message: 'supabase-js lives only in src/lib/sync.',
};
/** Features talk to each other only through their index.ts barrels. */
const FEATURE_BARREL = {
  group: ['@/features/*/*', '!@/features/*/index'],
  message: 'Feature A imports feature B only through its index.ts barrel.',
};

/** Only src/lib/sync builds a gateway: everyone else gets the session-checked one. */
const RAW_GATEWAY = {
  group: ['**/sync/supabase-gateway', '**/sync/supabase-gateway.ts'],
  message: 'The raw gateway lives inside src/lib/sync; use createSessionGateway.',
};

const noDesignLiteralsOutsideTheme = {
  files: ['apps/mobile/**/*.{ts,tsx}'],
  ignores: ['apps/mobile/src/lib/theme/**', 'apps/mobile/app.config.ts'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: `Literal[value=/${HEX_COLOUR}/]`,
        message: 'Colours live only in src/lib/theme/themes/*.ts; read them via useTheme().',
      },
      {
        selector: `TemplateElement[value.raw=/${HEX_COLOUR}/]`,
        message: 'Colours live only in src/lib/theme/themes/*.ts; read them via useTheme().',
      },
      {
        selector: `Literal[value=/${FONT_NAME}/]`,
        message: 'Font names live only in src/lib/theme/themes/*.ts.',
      },
      {
        selector: "NewExpression[callee.object.name='Intl']",
        message:
          'Intl objects are made once per locale (numberFormatOf / pluralRulesOf in shared i18n).',
      },
      {
        selector: "CallExpression[callee.name='getLocales']",
        message: 'The locale is read once in src/lib/i18n (detectLocale / refreshLocale).',
      },
      {
        selector:
          "CallExpression[callee.name=/^useAppStore(Shallow)?$/] > ArrowFunctionExpression[body.type='ObjectExpression']",
        message:
          'A selector returns stored values or primitives; small objects go through a named selector and useAppStoreShallow.',
      },
      {
        selector:
          'CallExpression[callee.name=/^useAppStore(Shallow)?$/] > ArrowFunctionExpression > MemberExpression.body[property.name=/^(cardsById|setsById|setIdsByCard|notesById|exerciseInfo)$/]',
        message:
          'Subscribe to one entity of a collection, never to the whole collection (state-model.md).',
      },
    ],
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'apps/mobile/.expo/**',
      'apps/mobile/android/**',
      'apps/mobile/ios/**',
      'apps/mobile/expo-env.d.ts',
      'supabase/.temp/**',
      'report/**',
      // git worktrees of parallel branches: each is linted in its own checkout
      '.worktrees/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.node },
    },
    plugins: { boundaries, 'react-hooks': reactHooks },
    settings: {
      'import/resolver': {
        typescript: {
          project: ['packages/shared/tsconfig.json', 'apps/mobile/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        },
      },
      'boundaries/include': ['packages/**/*', 'apps/**/*'],
      'boundaries/elements': [
        { type: 'shared', pattern: 'packages/shared/src/**', partialMatch: false },
        { type: 'mobile-app', pattern: 'apps/mobile/app/**', partialMatch: false },
        {
          type: 'mobile-feature',
          pattern: 'apps/mobile/src/features/*/**',
          partialMatch: false,
          capture: ['feature'],
        },
        { type: 'mobile-ui', pattern: 'apps/mobile/src/components/ui/**', partialMatch: false },
        {
          type: 'mobile-components',
          pattern: 'apps/mobile/src/components/**',
          partialMatch: false,
        },
        { type: 'mobile-lib', pattern: 'apps/mobile/src/lib/**', partialMatch: false },
        { type: 'mobile-config', pattern: 'apps/mobile/src/config/**', partialMatch: false },
        { type: 'mobile-root', pattern: 'apps/mobile/*.{ts,tsx,js,mjs}', partialMatch: false },
      ],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-floating-promises': 'error',
      // Failures go through the one error sink (apps/mobile/src/lib/errors/error-sink.ts);
      // scripts print with process.stdout / process.stderr.
      'no-console': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-exports': [
        'error',
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tally/shared/src/*', '**/packages/shared/src/*'],
              message: 'Import shared through its public entry points (@tally/shared/<domain>).',
            },
            FEATURE_BARREL,
          ],
        },
      ],
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            {
              from: { element: { type: 'shared' } },
              allow: { to: { element: { type: 'shared' } } },
            },
            {
              from: { element: { type: ['mobile-app', 'mobile-feature', 'mobile-components'] } },
              allow: {
                to: {
                  element: {
                    type: [
                      'mobile-feature',
                      'mobile-components',
                      'mobile-ui',
                      'mobile-lib',
                      'mobile-config',
                      'shared',
                    ],
                  },
                },
              },
            },
            {
              from: { element: { type: 'mobile-ui' } },
              allow: { to: { element: { type: ['mobile-ui', 'mobile-lib'] } } },
            },
            {
              from: { element: { type: 'mobile-lib' } },
              allow: { to: { element: { type: ['mobile-lib', 'mobile-config', 'shared'] } } },
            },
            {
              from: { element: { type: 'mobile-config' } },
              allow: { to: { element: { type: ['mobile-config', 'shared'] } } },
            },
            {
              from: { element: { type: 'mobile-root' } },
              allow: { to: { element: { type: ['mobile-root', 'mobile-config'] } } },
            },
          ],
        },
      ],
    },
  },
  {
    // The contract layer knows no framework.
    files: ['packages/shared/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', 'expo', 'expo-*', '@expo/*', '@supabase/*'],
              message: 'packages/shared is pure TS + zod.',
            },
          ],
        },
      ],
    },
  },
  {
    // supabase-js is used only in src/lib/sync.
    files: ['apps/mobile/app/**', 'apps/mobile/src/features/**', 'apps/mobile/src/components/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            RAW_GATEWAY,
            SUPABASE_IN_SYNC,
            {
              group: ['zustand', 'zustand/*'],
              message: 'Screens read the app store through useAppStore / useAppStoreShallow only.',
            },
            FEATURE_BARREL,
          ],
        },
      ],
    },
  },
  {
    // The rest of src/lib (runtime, store, …) never reaches the raw gateway either.
    files: ['apps/mobile/src/lib/**/*.{ts,tsx}'],
    ignores: ['apps/mobile/src/lib/sync/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            RAW_GATEWAY,
            {
              group: ['@tally/shared/src/*', '**/packages/shared/src/*'],
              message: 'Import shared through its public entry points (@tally/shared/<domain>).',
            },
          ],
        },
      ],
    },
  },
  {
    // Design-system components carry no domain vocabulary and never talk to the network.
    files: ['apps/mobile/src/components/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            RAW_GATEWAY,
            {
              group: ['@tally/shared', '@tally/shared/*', '@supabase/*', '@/features/*'],
              message: 'components/ui is domain-free.',
            },
          ],
        },
      ],
    },
  },
  {
    // A screen's own UI store (one per screen) is the only zustand store outside src/lib/store.
    // It may import zustand; every other import rule of the features still holds.
    files: ['apps/mobile/src/features/*/hooks/*-ui-store.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [RAW_GATEWAY, SUPABASE_IN_SYNC, FEATURE_BARREL] },
      ],
    },
  },
  {
    // expo-router discovers screens by their default export: the one sanctioned exception.
    files: ['apps/mobile/app/**/*.tsx'],
    rules: { 'no-restricted-exports': 'off' },
  },
  {
    // The one error sink: the only console caller in the workspace.
    files: ['apps/mobile/src/lib/errors/error-sink.ts'],
    rules: { 'no-console': 'off' },
  },
  noDesignLiteralsOutsideTheme,
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    ...tseslint.configs.disableTypeChecked,
    rules: { ...tseslint.configs.disableTypeChecked.rules, 'no-restricted-exports': 'off' },
  },
);
