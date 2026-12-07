// pnpm screenshots — web previews of the workout screen in 4 themes × 2 modes at 390×844.
// Builds the web target (expo export -p web), serves it with a one-page fallback and captures
// every scenario of apps/mobile/src/lib/preview with Playwright (decisions/platform.md).
//
//   node scripts/screenshots.mjs [--skip-export] [--dist <dir>] [--out <dir>] [--locale ru-RU]
//                                [--scenarios feed,done] [--themes chalk] [--modes light]
//
// Needs a Chromium for Playwright: `npx playwright install chromium`, or point
// PLAYWRIGHT_BROWSERS_PATH at an existing one. Output goes to docs/screenshots/s3.2 (ignored).
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'apps', 'mobile');
const SCENARIOS = [
  'feed',
  'done',
  'skipped',
  'search',
  'toast',
  'timed',
  'step',
  'menu',
  'offline',
  'unsaved',
];
const THEMES = ['chalk', 'clay', 'steel', 'night'];
const MODES = ['light', 'dark'];
const QUERY = { 'ru-RU': 'жим', 'en-US': 'press', 'pl-PL': 'wycisk' };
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
const out = resolve(arg('out', join(ROOT, 'docs', 'screenshots', 's3.2')));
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

const capture = async (page, base, shot) => {
  const q = shot.scenario === 'search' ? `&q=${encodeURIComponent(QUERY[locale] ?? '')}` : '';
  await page.goto(
    `${base}/workout/preview?s=${shot.scenario}&theme=${shot.theme}&mode=${shot.mode}${q}`,
  );
  await page.waitForSelector('[data-testid="screen-workout"]');
  await page.evaluate('document.fonts.ready');
  await page.waitForTimeout(SETTLE_MS);
  const file = join(out, `${shot.scenario}-${shot.theme}-${shot.mode}.png`);
  await page.screenshot({ path: file });
  return file;
};

const main = async () => {
  if (!process.argv.includes('--skip-export')) exportWeb();
  const { chromium } = await import('playwright');
  mkdirSync(out, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const theme of list('themes', THEMES)) {
      for (const mode of list('modes', MODES)) {
        const context = await browser.newContext({ viewport: VIEWPORT, locale, colorScheme: mode });
        for (const scenario of list('scenarios', SCENARIOS)) {
          const page = await context.newPage();
          process.stdout.write(`${await capture(page, base, { scenario, theme, mode })}\n`);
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
