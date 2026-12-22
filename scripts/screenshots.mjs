// pnpm screenshots — web previews of every tab in every theme × mode at 390×844, of the tabs
// that show a refused change with one, with and without a network, and of the library after the
// taps and the typing that open its other states. Builds the web target (expo export -p web),
// serves it with a one-page fallback and captures every preview of apps/mobile/src/lib/preview
// with Playwright (decisions/platform.md). Each capture is checked right before it is written:
// the screen's own testID is on the page with text in it, and the page root says the store holds
// the theme, mode and state of the sync the URL asked for; a blank, wrong or default page fails
// the run. First it checks that the start route ("/") opens the first tab.
//
//   node scripts/screenshots.mjs [--skip-export] [--dist <dir>] [--out <dir>] [--locale ru-RU]
//                                [--tabs today,library] [--themes chalk] [--modes light]
//
// Needs a Chromium for Playwright: `npx playwright install chromium`, or point
// PLAYWRIGHT_BROWSERS_PATH at an existing one. Output goes to docs/screenshots/previews
// (ignored). The tabs, themes, modes, testIDs and the preview's query are read from their owners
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
  LIBRARY_TEST_ID,
  SYNC_TEST_ID,
  TAB,
  TABS,
  tabScreenTestId,
} from '../packages/shared/src/model/app-routes.ts';
// eslint-disable-next-line no-restricted-imports -- see above
import { EXERCISE_TYPE, MUSCLE_GROUP } from '../packages/shared/src/model/exercise-constants.ts';
// eslint-disable-next-line no-restricted-imports -- see above
import { THEME_MODE, THEME_NAME } from '../packages/shared/src/model/constants.ts';
import {
  PREVIEW_QUERY,
  PREVIEW_SYNC,
  previewSearch,
  previewSelection,
  previewStateAttribute,
} from '../apps/mobile/src/lib/preview/preview-query.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'apps', 'mobile');
const THEMES = Object.values(THEME_NAME);
// The system mode follows the browser; light and dark are captured explicitly.
const MODES = [THEME_MODE.Light, THEME_MODE.Dark];
const byTestId = (testId) => `[data-testid="${testId}"]`;
const tap = (testId) => (page) => page.click(byTestId(testId));
const type = (text) => (page) => page.fill(byTestId(LIBRARY_TEST_ID.Search), text);

/**
 * What the library shows after the user did something: the name of the capture, what is done, and the
 * element that must show text then. The searches are in Russian, the default locale of the run: one
 * that finds exercises by their names and by a synonym, one that finds nothing.
 */
const LIBRARY_STATES = [
  { state: 'bodyweight', act: tap(LIBRARY_TEST_ID.type(EXERCISE_TYPE.Bodyweight)) },
  { state: 'cardio', act: tap(LIBRARY_TEST_ID.type(EXERCISE_TYPE.Cardio)) },
  { state: 'search', act: type('становая') },
  { state: 'nothing-found', act: type('йога'), shows: LIBRARY_TEST_ID.NothingFound },
  {
    state: 'group',
    act: tap(LIBRARY_TEST_ID.group(MUSCLE_GROUP.Shoulders)),
    shows: LIBRARY_TEST_ID.GroupScreen,
  },
];

/** What is captured: every tab as it opens, the tabs that say something of the sync, the states of the library. */
const SCENES = [
  ...TABS.map((tab) => ({ tab, sync: PREVIEW_SYNC.Sent, state: null })),
  ...[PREVIEW_SYNC.Refused, PREVIEW_SYNC.RefusedOffline].flatMap((sync) =>
    [TAB.Today, TAB.Settings].map((tab) => ({ tab, sync, state: sync })),
  ),
  ...LIBRARY_STATES.map((scene) => ({ tab: TAB.Library, sync: PREVIEW_SYNC.Sent, ...scene })),
];
const VIEWPORT = { width: 390, height: 844 };
const SETTLE_MS = 600;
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

/** Throws unless the element is visible and shows text: a blank capture never passes. */
const expectText = async (page, testId, what) => {
  const element = page.locator(byTestId(testId)).first();
  await element.waitFor({ state: 'visible' });
  const text = (await element.innerText()).trim();
  if (text.length === 0) throw new Error(`${what}: ${testId} is on the page but shows no text`);
  return text;
};

/** Throws unless the page root says the preview's store holds what the URL asked for. */
const expectSelection = async (page, selection, what) => {
  const root = page.locator('html');
  for (const key of Object.values(PREVIEW_QUERY)) {
    const shown = await root.getAttribute(previewStateAttribute(key));
    if (shown !== selection[key]) {
      throw new Error(`${what}: the preview shows ${key} ${String(shown)}`);
    }
  }
};

const capture = async (page, base, shot) => {
  const selection = previewSelection(shot.theme, shot.mode, shot.sync);
  const search = previewSearch(selection);
  await page.goto(`${base}${APP_ROUTES.tab(shot.tab)}${search}`);
  const what = `${shot.tab} ${shot.state ?? ''} ${search}`;
  await page.evaluate('document.fonts.ready');
  await shot.act?.(page);
  await page.waitForTimeout(SETTLE_MS);
  // Checked last, right before the capture: what the screenshot shows is what is checked.
  await expectText(page, shot.shows ?? tabScreenTestId(shot.tab), what);
  await expectSelection(page, selection, what);
  if (shot.sync !== PREVIEW_SYNC.Sent) {
    await expectText(page, SYNC_TEST_ID.Refused, what);
    // The last line of «Аккаунт», when the tab has it, brings the plaque into view too.
    const line = page.locator(byTestId(SYNC_TEST_ID.Unsent));
    if ((await line.count()) > 0) await line.scrollIntoViewIfNeeded();
  }
  const state = shot.state === null ? '' : `-${shot.state}`;
  const file = join(out, `${shot.tab}-${shot.theme}-${shot.mode}${state}.png`);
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
        const shown = list('tabs', TABS);
        for (const scene of SCENES.filter(({ tab }) => shown.includes(tab))) {
          const page = await context.newPage();
          process.stdout.write(`${await capture(page, base, { ...scene, theme, mode })}\n`);
          await page.close();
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
