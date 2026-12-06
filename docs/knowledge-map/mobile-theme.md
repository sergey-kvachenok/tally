# mobile-theme — `apps/mobile/src/lib/theme`

| Symbol | File | Purpose | Notes |
|---|---|---|---|
| `ThemeTokens` / `Palette` / `FontFamilies` / `Radii` | `src/lib/theme/tokens.ts` | Shape every theme file fills: light+dark palette, fonts, radii | adding a field breaks all four themes on purpose |
| `Theme` | `src/lib/theme/tokens.ts` | Resolved theme given to components: one palette + spacing, type, touch | |
| `TOUCH` / `SPACING` / `TYPE_SCALE` / `MIN_TEXT_CONTRAST` | `src/lib/theme/tokens.ts` | The only numeric design values (48/56 dp, spacing, type sizes, 4.5:1) | |
| `chalk` / `clay` / `steel` / `night` | `src/lib/theme/themes/chalk.ts` | Theme files from the design passports (one each: themes/clay.ts, steel.ts, night.ts) | hex and font names allowed only here |
| `THEMES` | `src/lib/theme/themes/index.ts` | Registry ThemeName → ThemeTokens | new theme = file + one line |
| `ThemeProvider` / `ThemeContext` / `resolveTheme` | `src/lib/theme/theme-provider.tsx` | Holds selection (theme, mode), resolves scheme from OS, memoizes Theme | selection moves to user_settings in S2 |
| `useTheme` | `src/lib/theme/use-theme.ts` | The only way components read tokens | throws outside the provider |
| `contrastRatio` / `relativeLuminance` | `src/lib/theme/contrast.ts` | WCAG contrast math for the token test and the dev gallery | #RRGGBB only |
