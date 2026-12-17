// pnpm screenshots — web previews of every tab in every theme × mode × scenario at 390×844.
// Builds the web target (expo export -p web), serves it with a one-page fallback and captures
// every scenario of apps/mobile/src/lib/preview with Playwright (decisions/platform.md). Each
// capture is checked before it is written: the screen's own testID is on the page with text in
// it, and a scenario's banner is there; a blank or wrong page fails the run. First it checks
// that the start route ("/") opens the first tab.
//
//   node scripts/screenshots.mjs [--skip-export] [--dist <dir>] [--out <dir>] [--locale ru-RU]
//                                [--tabs today,library] [--scenarios base] [--themes chalk]
//                                [--modes light]
//
// Needs a Chromium for Playwright: `npx playwright install chromium`, or point
// PLAYWRIGHT_BROWSERS_PATH at an existing one. Output goes to docs/screenshots/previews
// (ignored). The tabs, themes, modes, scenarios and testIDs are read from their owners
// (TypeScript files without imports, loaded by Node's type stripping).
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Node loads these import-free files directly; the @tally/shared/model barrel needs a bundler.
// eslint-disable-next-line no-restricted-imports -- see above
import {
  APP_ROUTES,
  FIRST_TAB,
  TABS,
  tabScreenTestId,
} from '../packages/shared/src/model/app-routes.ts';
// eslint-disable-next-line no-restricted-imports -- see above
import { THEME_MODE, THEME_NAME } from '../packages/shared/src/model/constants.ts';
import { SYNC_BANNER_TEST_ID } from '../apps/mobile/src/components/sync-banner-id.ts';
import { PREVIEW_SCENARIO } from '../apps/mobile/src/lib/preview/preview-scenario.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'apps', 'mobile');
const SCENARIOS = Object.values(PREVIEW_SCENARIO);
const THEMES = Object.values(THEME_NAME);
// The system mode follows the browser; light and dark are captured explicitly.
const MODES = [THEME_MODE.Light, THEME_MODE.Dark];
const VIEWPORT = { width: 390, height: 844 };
const SETTLE_MS = 600;
// The scenario that shows the sync banner.
const BANNER = { testId: SYNC_BANNER_TEST_ID, scenario: PREVIEW_SCENARIO.Unsaved };
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const list = (name, all) => arg(name, null)?.split(',') ?? all;

const dist = resolve(arg('dist', join(MOBILE, 'dist', 'web')));
const out = resolve(arg('out', join(ROOT, 'docs', 'screenshots', 'previews')));
const locale = arg('locale', 'ru-RU');

const exportWeb = () => {
  const run = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', dist], {
    cwd: MOBILE,
    stdio: 'inherit',
  });
  if (run.status !== 0) throw new Error('expo export -p web failed');
};

/** Static files of the export; any other path gets index.html (expo-router, single output). */
const serve = () =>
  new Promise((done) => {
    const server = createServer((req, res) => {
      const path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => done(server));
  });

const byTestId = (testId) => `[data-testid="${testId}"]`;

/** Throws unless the element is visible and shows text: a blank capture never passes. */
const expectText = async (page, testId, what) => {
  const element = page.locator(byTestId(testId)).first();
  await element.waitFor({ state: 'visible' });
  const text = (await element.innerText()).trim();
  if (text.length === 0) throw new Error(`${what}: ${testId} is on the page but shows no text`);
  return text;
};

const capture = async (page, base, shot) => {
  const query = `s=${shot.scenario}&theme=${shot.theme}&mode=${shot.mode}`;
  await page.goto(`${base}${APP_ROUTES.tab(shot.tab)}?${query}`);
  const what = `${shot.tab} ${query}`;
  await expectText(page, tabScreenTestId(shot.tab), what);
  if (shot.scenario === BANNER.scenario) await expectText(page, BANNER.testId, what);
  await page.evaluate('document.fonts.ready');
  await page.waitForTimeout(SETTLE_MS);
  const file = join(out, `${shot.tab}-${shot.scenario}-${shot.theme}-${shot.mode}.png`);
  await page.screenshot({ path: file });
  return file;
};

/** A cold start opens "/": it must land on the first tab, never on an unmatched route. */
const checkStart = async (browser, base) => {
  const page = await browser.newPage({ viewport: VIEWPORT, locale });
  await page.goto(`${base}${APP_ROUTES.start()}`);
  await expectText(page, tabScreenTestId(FIRST_TAB), `start route ${APP_ROUTES.start()}`);
  process.stdout.write(`start route ${APP_ROUTES.start()} → ${page.url()}\n`);
  await page.close();
};

const main = async () => {
  if (!process.argv.includes('--skip-export')) exportWeb();
  const { chromium } = await import('playwright');
  mkdirSync(out, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    await checkStart(browser, base);
    for (const theme of list('themes', THEMES)) {
      for (const mode of list('modes', MODES)) {
        const context = await browser.newContext({ viewport: VIEWPORT, locale, colorScheme: mode });
        for (const tab of list('tabs', TABS)) {
          for (const scenario of list('scenarios', SCENARIOS)) {
            const page = await context.newPage();
            const shot = { tab, scenario, theme, mode };
            process.stdout.write(`${await capture(page, base, shot)}\n`);
            await page.close();
          }
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
};

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
