// The app icons: the approved logo (`ICON_FILE.logo`, used as it is) and the PNG files
// `pnpm icons` (scripts/make-app-icons.mjs) renders from it; app.config.ts points the build at
// them. Import-free, so Node's type stripping loads it in the script.

/** The folder of the logo and the icons, relative to the app root. */
export const ICONS_DIR = 'assets/icons';

/** The files in `ICONS_DIR`: the logo and what `pnpm icons` renders from it. */
export const ICON_FILE = {
  logo: 'logo.svg',
  icon: 'icon.png',
  adaptiveForeground: 'adaptive-foreground.png',
  adaptiveMonochrome: 'adaptive-monochrome.png',
} as const;

export type LogoColors = { ground: string; mark: string };

const FILL = /\bfill="(#[0-9A-Fa-f]{6})"/g;

/**
 * The logo's two colours, read from its SVG text: the ground is the fill of the first painted
 * element (the tile the sign is drawn on), the mark is the one other fill. Throws on any other
 * set of fills, so a changed logo is never read half-way.
 */
export function logoColors(svg: string): LogoColors {
  const fills = [...new Set(Array.from(svg.matchAll(FILL), (match) => match[1]))];
  const [ground, mark] = fills;
  if (fills.length !== 2 || ground === undefined || mark === undefined) {
    throw new Error(`logo: expected two fill colours, found [${fills.join(', ')}]`);
  }
  return { ground, mark };
}
